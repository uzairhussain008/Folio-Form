import { useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import type { CategoryRecord } from '../../lib/contentTypes.ts';
import {
  deleteCategoryFromFirestore,
  saveCategoryToFirestore,
  seedSection4CategoriesToFirestore,
} from '../../lib/firestoreAdminActions.ts';
import { sanitizeSlug } from '../../lib/sanitize.ts';

interface AdminCategoriesManagerProps {
  categories: CategoryRecord[];
  onRefresh: () => Promise<void>;
}

export function AdminCategoriesManager({
  categories,
  onRefresh,
}: AdminCategoriesManagerProps) {
  const [seeding, setSeeding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const mainCategories = categories.filter((c) => c.parentId === null);

  const handleSeed = async () => {
    setSeeding(true);
    setErrMsg('');
    setMsg('');
    try {
      const count = await seedSection4CategoriesToFirestore();
      await onRefresh();
      setMsg(`Seeded ${count} Section 4 categories and subcategories into Firestore.`);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to seed categories.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg('');
    setMsg('');
    try {
      const parent = mainCategories.find((m) => m.id === parentId) || null;
      await saveCategoryToFirestore({
        name,
        slug: slug || sanitizeSlug(name),
        description,
        parentId: parent ? parent.id : null,
        parentSlug: parent ? parent.slug : null,
        sortOrder,
        isFeatured: !parent,
      });
      setName('');
      setSlug('');
      setDescription('');
      setParentId('');
      await onRefresh();
      setMsg('Category saved to Firestore.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSaving(true);
    setErrMsg('');
    try {
      await deleteCategoryFromFirestore(id);
      setConfirmDeleteId(null);
      await onRefresh();
      setMsg('Category deleted.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to delete category.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#625D56] mb-1">
            Taxonomy Database
          </p>
          <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
            Categories &amp; Subcategories
          </h2>
          <p className="text-sm text-[#625D56] mt-1">
            Currently storing {categories.length} records in Firestore ({mainCategories.length} departments).
          </p>
        </div>

        <button
          type="button"
          disabled={seeding}
          onClick={handleSeed}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          {seeding ? 'Seeding Taxonomy...' : 'Seed Section 4 Taxonomy (46 records)'}
        </button>
      </div>

      {errMsg && (
        <div role="alert" className="border border-red-300 bg-red-50 p-4 text-xs text-red-900">
          {errMsg}
        </div>
      )}
      {msg && (
        <div role="status" className="border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
          {msg}
        </div>
      )}

      {/* Add Category Form */}
      <form
        onSubmit={handleCreate}
        className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-4"
      >
        <h3 className="font-serif text-lg font-medium text-[#1A1917]">
          Add Category or Subcategory
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="cat-name" className="block text-xs font-medium text-[#1A1917] mb-1">
              Name *
            </label>
            <input
              id="cat-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSlug(sanitizeSlug(e.target.value));
              }}
              className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>
          <div>
            <label htmlFor="cat-slug" className="block text-xs font-medium text-[#1A1917] mb-1">
              Slug *
            </label>
            <input
              id="cat-slug"
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(sanitizeSlug(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>
          <div>
            <label htmlFor="cat-parent" className="block text-xs font-medium text-[#1A1917] mb-1">
              Parent Department
            </label>
            <select
              id="cat-parent"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
            >
              <option value="">None (Main Category)</option>
              {mainCategories.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cat-order" className="block text-xs font-medium text-[#1A1917] mb-1">
              Sort Order
            </label>
            <input
              id="cat-order"
              type="number"
              min={0}
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5] tabular-nums"
            />
          </div>
        </div>
        <div>
          <label htmlFor="cat-desc" className="block text-xs font-medium text-[#1A1917] mb-1">
            Description
          </label>
          <input
            id="cat-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1A1917] text-[#FBF9F5] hover:bg-[#1B3B6F]"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          {saving ? 'Saving...' : 'Save Category'}
        </button>
      </form>

      {/* Firestore Categories Table */}
      <div className="border border-[#E3DDD3] bg-[#FFFFFF]">
        {categories.length === 0 ? (
          <div className="p-8 text-sm text-[#625D56]">
            No categories stored in Firestore yet. Click “Seed Section 4 Taxonomy” above to populate the database.
          </div>
        ) : (
          <div className="divide-y divide-[#E3DDD3]">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#1A1917]">{cat.name}</span>
                    <span className="text-xs font-mono text-[#625D56]">
                      {cat.parentSlug ? `/${cat.parentSlug}/${cat.slug}` : `/${cat.slug}`}
                    </span>
                  </div>
                  <p className="text-xs text-[#625D56] truncate">{cat.description}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono text-[#625D56] tabular-nums">
                    #{cat.sortOrder}
                  </span>
                  {confirmDeleteId === cat.id ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDelete(cat.id)}
                        className="text-xs font-semibold text-red-700 hover:underline"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-xs text-[#625D56]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete category ${cat.name}`}
                      onClick={() => setConfirmDeleteId(cat.id)}
                      className="p-1.5 text-[#625D56] hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
