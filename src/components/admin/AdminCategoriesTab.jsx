import React from 'react';
import { Plus, Trash2 } from 'lucide-react';

export default function AdminCategoriesTab({
  categories = [],
  newCategoryName = '',
  setNewCategoryName,
  onCreateCategory,
  onDeleteCategory,
}) {
  return (
    <div className="max-w-xl bg-white border-2 border-[#123B5D]/20 rounded-3xl p-6 space-y-5 shadow-[0_4px_0_#123B5D]/15">
      <h2 className="text-lg font-black text-[#123B5D]">Gestionar categorías</h2>
      <form onSubmit={onCreateCategory} className="flex gap-2">
        <input
          type="text"
          placeholder="Nueva categoría..."
          value={newCategoryName}
          onChange={(e) => setNewCategoryName(e.target.value)}
          className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-[#123B5D]"
        />
        <button
          type="submit"
          className="bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] border-2 border-[#123B5D] shadow-[0_2px_0_#123B5D] font-extrabold px-4 py-2 rounded-xl text-sm inline-flex items-center gap-1"
        >
          <Plus className="w-4 h-4" /> Crear
        </button>
      </form>
      <div className="divide-y divide-slate-200">
        {categories.length === 0 ? (
          <p className="py-4 text-xs text-slate-500">No hay categorías creadas aún.</p>
        ) : (
          categories.map((c) => (
            <div key={c.id} className="py-2.5 flex items-center justify-between text-sm">
              <span className="font-bold text-slate-900">{c.name}</span>
              <button
                type="button"
                onClick={() => onDeleteCategory(c.id)}
                className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" /> Eliminar
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
