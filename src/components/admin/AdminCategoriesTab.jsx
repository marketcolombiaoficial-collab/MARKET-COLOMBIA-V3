import React from 'react';
import { Plus } from 'lucide-react';

export default function AdminCategoriesTab({
  categories = [],
  newCategoryName = '',
  setNewCategoryName,
  onCreateCategory,
  onDeleteCategory,
}) {
  return (
    <div className="max-w-xl mc-holo-panel rounded-3xl p-6 space-y-5">
      <h2 className="text-lg font-extrabold text-[#F2C14E]">Gestionar categorías</h2>
      <form onSubmit={onCreateCategory} className="flex gap-2">
        <input
          type="text"
          placeholder="Nueva categoría..."
          value={newCategoryName}
          onChange={(e) => setNewCategoryName(e.target.value)}
          className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
        />
        <button
          type="submit"
          className="bg-[#F2C14E] text-slate-950 font-extrabold px-4 py-2 rounded-xl text-sm inline-flex items-center gap-1"
        >
          <Plus className="w-4 h-4" /> Crear
        </button>
      </form>
      <div className="divide-y divide-slate-800">
        {categories.map((c) => (
          <div key={c.id} className="py-2.5 flex items-center justify-between text-sm">
            <span className="font-semibold text-white">{c.name}</span>
            <button
              type="button"
              onClick={() => onDeleteCategory(c.id)}
              className="text-xs text-rose-300 hover:underline"
            >
              Eliminar
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
