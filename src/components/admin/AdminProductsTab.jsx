import React from 'react';
import {
  Sparkles,
  Upload,
  ChevronUp,
  ChevronDown,
  X,
  Video,
  Layers,
  Plus,
  Trash2,
  BookOpen,
  Edit3,
  Store,
  Copy,
} from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import { SHIPPING_MODES } from '../../config/storeDefaults';
import { SHIPPING_TIERS } from '../../utils/shippingCalculator';
import ProductEditorPreview from '../ProductEditorPreview';

export default function AdminProductsTab({
  products = [],
  categories = [],
  sellersList = [],
  guidesLibrary = [],
  emptyProduct,
  productForm,
  setProductForm,
  isDraggingImages = false,
  setIsDraggingImages,
  uploadingImages = false,
  savingProduct = false,
  guideDraftId = null,
  guideDraftTitle = '',
  setGuideDraftTitle,
  guideDraftContent = '',
  setGuideDraftContent,
  activeFormImages = [],
  activeVariantLabels = [],
  previewDraftProduct,
  selectedCategoryName = '',
  formShippingQuote,
  onSaveProduct,
  onImageUpload,
  onDropImages,
  onMoveProductImage,
  onAddCustomSpecRow,
  onUpdateCustomSpecRow,
  onRemoveCustomSpecRow,
  onSetModelImage,
  onToggleGuideOnProduct,
  onEditGuideInLibrary,
  onDeleteGuideFromLibrary,
  onSaveGuideToLibrary,
  onDuplicateAsOtherSeller,
  onEditProduct,
  onDeleteProduct,
  onPreviewImage,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-7 space-y-6">
        <form
          onSubmit={onSaveProduct}
          className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-lg font-extrabold text-[#123B5D]">
              {productForm.id ? 'Editar producto' : 'Publicar nuevo producto'}
            </h2>
            {productForm.id && (
              <button
                type="button"
                onClick={() => setProductForm(emptyProduct)}
                className="text-xs text-[#D94F4F] font-bold hover:underline"
              >
                Cancelar edición
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre del producto (opcional)
              </label>
              <input
                type="text"
                placeholder="Ej: Audífonos inalámbricos o Parrilla eléctrica"
                value={productForm.title}
                onChange={(e) => setProductForm({ ...productForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Vendedor asignado *
              </label>
              <select
                value={productForm.seller_id}
                onChange={(e) => {
                  const chosen = sellersList.find((s) => s.id === e.target.value);
                  setProductForm({
                    ...productForm,
                    seller_id: e.target.value,
                    seller_name: chosen?.name || productForm.seller_name,
                  });
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {sellersList.length === 0 ? (
                  <option value="">Market Colombia Oficial</option>
                ) : (
                  sellersList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({Number(s.rating_stars ?? 5).toFixed(1)} ★)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Precio fijo en COP *
              </label>
              <input
                type="number"
                required
                min="0"
                value={productForm.price}
                onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Precio anterior / oferta (opcional)
              </label>
              <input
                type="number"
                min="0"
                value={productForm.compare_at_price}
                onChange={(e) =>
                  setProductForm({ ...productForm, compare_at_price: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Categoría (opcional)
              </label>
              <select
                value={productForm.category_id}
                onChange={(e) =>
                  setProductForm({ ...productForm, category_id: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Sin categoría</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Modalidad de envío
              </label>
              <select
                value={productForm.shipping_type}
                onChange={(e) =>
                  setProductForm({ ...productForm, shipping_type: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {SHIPPING_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Calidad del envío
              </label>
              <select
                value={productForm.shipping_tier}
                onChange={(e) =>
                  setProductForm({ ...productForm, shipping_tier: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {SHIPPING_TIERS.map((tier) => (
                  <option key={tier.id} value={tier.label}>
                    {tier.label} ({tier.eta})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-2">
              <label className="block text-xs font-extrabold text-emerald-950">
                Etiqueta de Envío Gratis (va a Apartado Gratis, no se cobra al encargado)
              </label>
              <select
                value={productForm.free_shipping_scope}
                onChange={(e) =>
                  setProductForm({
                    ...productForm,
                    free_shipping_scope: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-emerald-300 px-3 py-2 text-sm bg-white font-bold text-slate-800"
              >
                <option value="none">Sin etiqueta de envío gratis (regla normal)</option>
                <option value="col">Envío gratis — Solo Envío Col</option>
                <option value="international">Envío gratis — Solo Envío International</option>
                <option value="both">Envío gratis — Envío Col e International</option>
              </select>
              <p className="text-[11px] font-semibold text-emerald-900">
                Simulación actual: {formShippingQuote?.label || ''}
              </p>
            </div>

            <div className="sm:col-span-2 p-4 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  Etiqueta personalizada para este producto (opcional)
                </label>
                {productForm.custom_badge_text && (
                  <button
                    type="button"
                    onClick={() =>
                      setProductForm((prev) => ({ ...prev, custom_badge_text: '' }))
                    }
                    className="text-xs font-bold text-[#D94F4F] hover:underline"
                  >
                    Quitar etiqueta
                  </button>
                )}
              </div>

              <input
                type="text"
                placeholder="Ej: N.º 10 de los más vendidos o N.º 1 en carros RC"
                value={productForm.custom_badge_text}
                onChange={(e) =>
                  setProductForm({ ...productForm, custom_badge_text: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Color de fondo
                  </label>
                  <input
                    type="color"
                    value={productForm.custom_badge_bg}
                    onChange={(e) =>
                      setProductForm({ ...productForm, custom_badge_bg: e.target.value })
                    }
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Color de texto
                  </label>
                  <input
                    type="color"
                    value={productForm.custom_badge_color}
                    onChange={(e) =>
                      setProductForm({ ...productForm, custom_badge_color: e.target.value })
                    }
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Brillo de etiqueta
                  </label>
                  <select
                    value={productForm.custom_badge_glow}
                    onChange={(e) =>
                      setProductForm({ ...productForm, custom_badge_glow: e.target.value })
                    }
                    className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-bold bg-white"
                  >
                    <option value="none">Sin brillo</option>
                    <option value="soft">Brillo suave</option>
                    <option value="high">Brillo alto</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Unidades disponibles (Stock) *
              </label>
              <input
                type="number"
                required
                min="0"
                value={productForm.stock_quantity}
                onChange={(e) =>
                  setProductForm({ ...productForm, stock_quantity: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Estado de publicación
              </label>
              <select
                value={productForm.status}
                onChange={(e) => setProductForm({ ...productForm, status: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="published">Publicado (Visible)</option>
                <option value="draft">Borrador (Oculto)</option>
                <option value="archived">Archivado</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Estrellas mostradas (1.0 a 5.0)
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                max="5"
                value={productForm.rating_override}
                onChange={(e) =>
                  setProductForm({ ...productForm, rating_override: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ventas este mes (número) *
              </label>
              <input
                type="number"
                required
                min="0"
                value={productForm.monthly_sales_count}
                onChange={(e) =>
                  setProductForm({ ...productForm, monthly_sales_count: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center gap-6">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={productForm.is_available}
                  onChange={(e) =>
                    setProductForm({ ...productForm, is_available: e.target.checked })
                  }
                />
                Disponible para compra
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={productForm.show_public_stats}
                  onChange={(e) =>
                    setProductForm({ ...productForm, show_public_stats: e.target.checked })
                  }
                />
                Mostrar ventas del mes al público
              </label>
            </div>

            <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-extrabold text-slate-800">
                  Imágenes del producto *
                </label>
                <div className="flex rounded-xl bg-white border border-slate-300 p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() =>
                      setProductForm((prev) => ({
                        ...prev,
                        imageMode: 'upload',
                        imageUrlsText: '',
                      }))
                    }
                    className={`px-3 py-1 rounded-lg ${
                      productForm.imageMode === 'upload'
                        ? 'bg-[#123B5D] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    Subir archivo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setProductForm((prev) => ({
                        ...prev,
                        imageMode: 'url',
                        images: [],
                      }))
                    }
                    className={`px-3 py-1 rounded-lg ${
                      productForm.imageMode === 'url'
                        ? 'bg-[#123B5D] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    URL directa
                  </button>
                </div>
              </div>

              {productForm.imageMode === 'upload' ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isDraggingImages) setIsDraggingImages(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingImages(false);
                  }}
                  onDrop={onDropImages}
                  className={`p-5 rounded-2xl border-2 border-dashed transition text-center space-y-2 ${
                    isDraggingImages
                      ? 'border-sky-500 bg-sky-50/90 ring-4 ring-sky-200'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <Upload className="w-6 h-6 mx-auto text-[#123B5D]" />
                  <p className="text-xs font-bold text-slate-800">
                    Arrastra tus fotos aquí o selecciona desde tu dispositivo
                  </p>
                  <label className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">
                    <span>{uploadingImages ? 'Subiendo fotos...' : 'Seleccionar fotos'}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={onImageUpload}
                      className="hidden"
                    />
                  </label>
                  {productForm.images.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                      {productForm.images.map((url, i) => (
                        <div
                          key={`${url}-${i}`}
                          className="relative w-20 h-20 rounded-xl overflow-hidden border bg-slate-100"
                        >
                          <img src={url} alt="" className="w-full h-full object-cover" />
                          <div className="absolute inset-x-0 bottom-0 bg-slate-950/75 flex items-center justify-between px-1 py-0.5 text-white">
                            <button
                              type="button"
                              onClick={() => onMoveProductImage(i, -1)}
                            >
                              <ChevronUp className="w-3 h-3 -rotate-90" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setProductForm({
                                  ...productForm,
                                  images: productForm.images.filter((_, idx) => idx !== i),
                                })
                              }
                              className="text-rose-300"
                            >
                              <X className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveProductImage(i, 1)}
                            >
                              <ChevronDown className="w-3 h-3 -rotate-90" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <textarea
                  rows="3"
                  placeholder="Pega enlaces directos de imagen (uno por línea)"
                  value={productForm.imageUrlsText}
                  onChange={(e) =>
                    setProductForm({ ...productForm, imageUrlsText: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                />
              )}
            </div>

            <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <label className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <Video className="w-4 h-4 text-[#123B5D]" /> Video del producto (opcional)
              </label>
              <input
                type="url"
                placeholder="Enlace directo (.mp4 / .webm) o YouTube"
                value={productForm.video_url}
                onChange={(e) =>
                  setProductForm({ ...productForm, video_url: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
              />
            </div>

            <div className="sm:col-span-2 p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                  <Layers className="w-4 h-4" /> Casillas personalizadas
                </label>
                <button
                  type="button"
                  onClick={onAddCustomSpecRow}
                  className="inline-flex items-center gap-1 bg-[#123B5D] text-white text-xs font-bold px-3 py-1.5 rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5" /> Agregar casilla
                </button>
              </div>
              {productForm.customSpecs.map((row, index) => (
                <div
                  key={index}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border"
                >
                  <input
                    type="text"
                    placeholder="Nombre"
                    value={row.label}
                    onChange={(e) =>
                      onUpdateCustomSpecRow(index, 'label', e.target.value)
                    }
                    className="sm:col-span-5 rounded-lg border px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Valor"
                    value={row.value}
                    onChange={(e) =>
                      onUpdateCustomSpecRow(index, 'value', e.target.value)
                    }
                    className="sm:col-span-6 rounded-lg border px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveCustomSpecRow(index)}
                    className="sm:col-span-1 flex justify-center p-1.5 rounded-lg bg-red-50 text-[#D94F4F]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="sm:col-span-2 space-y-3">
              <input
                type="text"
                placeholder="Modelos / colores (separados por coma)"
                value={productForm.variantsText}
                onChange={(e) =>
                  setProductForm({ ...productForm, variantsText: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              {activeVariantLabels.length > 0 && activeFormImages.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border space-y-2">
                  <p className="text-xs font-extrabold text-[#123B5D]">Foto por modelo</p>
                  {activeVariantLabels.map((vLabel) => (
                    <div
                      key={vLabel}
                      className="flex items-center justify-between gap-2 bg-white p-2 rounded-xl border"
                    >
                      <span className="text-xs font-bold">{vLabel}</span>
                      <select
                        value={productForm.modelImages?.[vLabel] || ''}
                        onChange={(e) => onSetModelImage(vLabel, e.target.value)}
                        className="rounded-lg border px-2.5 py-1 text-xs bg-white"
                      >
                        <option value="">Sin foto vinculada</option>
                        {activeFormImages.map((imgUrl, idx) => (
                          <option key={idx} value={imgUrl}>
                            Foto #{idx + 1}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
              <input
                type="text"
                placeholder="Submodelos o tallas (separados por coma)"
                value={productForm.submodelsText}
                onChange={(e) =>
                  setProductForm({ ...productForm, submodelsText: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border space-y-3">
              <span className="text-xs font-extrabold text-[#123B5D] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" /> Mis guías guardadas
              </span>
              <div className="flex flex-wrap gap-2">
                {guidesLibrary.map((guide) => {
                  const isChecked = (productForm.selectedGuides || []).some(
                    (sg) =>
                      sg.id === guide.id ||
                      (sg.title || '').trim().toLowerCase() ===
                        (guide.title || '').trim().toLowerCase()
                  );
                  return (
                    <div
                      key={guide.id}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${
                        isChecked
                          ? 'bg-[#123B5D] text-white border-[#123B5D]'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => onToggleGuideOnProduct(guide)}
                        />
                        <span>{guide.title}</span>
                      </label>
                      <button type="button" onClick={() => onEditGuideInLibrary(guide)}>
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteGuideFromLibrary(guide.id)}
                        className="text-[#D94F4F]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="p-3 rounded-2xl bg-white border space-y-2">
                <input
                  type="text"
                  placeholder="Nombre de la guía"
                  value={guideDraftTitle}
                  onChange={(e) => setGuideDraftTitle(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                />
                <textarea
                  rows="2"
                  placeholder="Información de la guía..."
                  value={guideDraftContent}
                  onChange={(e) => setGuideDraftContent(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={onSaveGuideToLibrary}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 text-white font-bold text-xs px-4 py-2 rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {guideDraftId ? 'Guardar cambios de la guía' : 'Guardar guía'}
                </button>
              </div>
            </div>

            <input
              type="text"
              placeholder="Marca"
              value={productForm.brand}
              onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Medidas"
              value={productForm.dimensions}
              onChange={(e) =>
                setProductForm({ ...productForm, dimensions: e.target.value })
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows="2"
              placeholder="Especificaciones técnicas"
              value={productForm.specifications}
              onChange={(e) =>
                setProductForm({ ...productForm, specifications: e.target.value })
              }
              className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows="3"
              placeholder="Descripción general"
              value={productForm.description}
              onChange={(e) =>
                setProductForm({ ...productForm, description: e.target.value })
              }
              className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={savingProduct}
            className="w-full py-3 rounded-2xl bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-extrabold text-sm shadow"
          >
            {savingProduct
              ? 'Guardando...'
              : productForm.id
              ? 'Guardar cambios del producto'
              : 'Publicar producto en Market Colombia'}
          </button>
        </form>

        <ProductEditorPreview
          draftProduct={previewDraftProduct}
          categoryName={selectedCategoryName}
        />
      </div>

      <div className="lg:col-span-5 space-y-3">
        <h2 className="text-lg font-extrabold text-white">
          Catálogo actual ({products.length})
        </h2>
        {products.map((p) => {
          const hasFreeScope =
            (p.free_shipping_scope && p.free_shipping_scope !== 'none') ||
            Boolean(p.free_shipping_enabled);
          return (
            <div
              key={p.id}
              className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    onPreviewImage?.(
                      p.images?.[0] ||
                        'https://placehold.co/100x100/071929/F2C14E?text=MC'
                    )
                  }
                  className="w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-slate-950 border border-slate-700"
                >
                  <img
                    src={
                      p.images?.[0] ||
                      'https://placehold.co/100x100/071929/F2C14E?text=MC'
                    }
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </button>
                <div className="min-w-0">
                  <p className="font-bold text-sm text-white truncate">{p.title}</p>
                  <p className="text-xs font-extrabold text-[#F2C14E]">
                    {formatCOP(p.price)} · {p.shipping_type} ·{' '}
                    {p.shipping_tier || 'Estándar'}
                  </p>
                  {hasFreeScope && (
                    <span className="inline-block text-[10px] font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 px-2 py-0.5 rounded-full mt-0.5">
                      Envío gratis ({p.free_shipping_scope || 'activo'})
                    </span>
                  )}
                  <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate mt-0.5">
                    <Store className="w-3 h-3" /> {p.seller_name} · Stock:{' '}
                    {p.stock_quantity}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onDuplicateAsOtherSeller(p)}
                  className="p-2 rounded-lg bg-amber-400/15 text-amber-200 hover:bg-amber-400/25"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onEditProduct(p)}
                  className="p-2 rounded-lg bg-slate-800 text-white hover:bg-slate-700"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteProduct(p.id)}
                  className="p-2 rounded-lg bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
