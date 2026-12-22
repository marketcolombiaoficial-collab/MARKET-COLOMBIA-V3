import React, { useState } from 'react';
import {
  Trash2,
  Reply,
  Send,
  Volume2,
  Image as ImageIcon,
  Users,
  User,
  CheckCircle2,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { playNotificationAudio } from '../../utils/notificationSound';
import { playOrResumeSound, validateAudioDuration, MAX_SOUND_DURATION_SEC } from '../../utils/uiSounds';

const DEFAULT_ICON_URL =
  'https://uzsjuaifsbfgqdvanrtt.supabase.co/storage/v1/object/public/VIDEOS/Untitled%20folder/market-colombia-icon.png.jpg';

export default function AdminMailboxTab({
  mailboxItems = [],
  filteredMailboxItems = [],
  mailboxSearch = '',
  setMailboxSearch,
  mailboxReplyDrafts = {},
  setMailboxReplyDrafts,
  onRefreshMailbox,
  onUpdateMailboxStatus,
  onDeleteMailboxItem,
  onReplyMailbox,
  onNotifyEvent,
  knownBuyers = [],
}) {
  const [audienceMode, setAudienceMode] = useState('broadcast'); // 'broadcast' | 'single'
  const [recipientEmail, setRecipientEmail] = useState('');
  const [category, setCategory] = useState('promo');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetUrl, setTargetUrl] = useState('/perfil?tab=notifications');
  const [imageUrl, setImageUrl] = useState('');
  const [soundUrl, setSoundUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [replyingId, setReplyingId] = useState(null);

  const handleUploadImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMedia(true);
    setFeedback(null);
    try {
      const fileExt = (file.name.split('.').pop() || 'jpg').toLowerCase();
      const fileName = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${fileExt}`;
      const path = `notifications/${fileName}`;
      const { error: upErr } = await supabase.storage
        .from('VIDEOS')
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from('VIDEOS').getPublicUrl(path);
      if (data?.publicUrl) {
        setImageUrl(data.publicUrl);
        setFeedback({ type: 'ok', text: 'Imagen cargada para la notificación.' });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err?.message || 'No se pudo subir la imagen; puedes pegar una URL directa.',
      });
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleUploadSound = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    const check = await validateAudioDuration(file, MAX_SOUND_DURATION_SEC);
    if (!check.ok) {
      setFeedback({
        type: 'err',
        text: `El audio supera ${MAX_SOUND_DURATION_SEC}s (${Math.round(check.duration)}s).`,
      });
      return;
    }
    setUploadingMedia(true);
    try {
      const fileExt = (file.name.split('.').pop() || 'mp3').toLowerCase();
      const fileName = `sound_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${fileExt}`;
      const path = `notifications/sounds/${fileName}`;
      const { error: upErr } = await supabase.storage
        .from('VIDEOS')
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from('VIDEOS').getPublicUrl(path);
      if (data?.publicUrl) {
        setSoundUrl(data.publicUrl);
        setFeedback({ type: 'ok', text: 'Sonido personalizado listo.' });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err?.message || 'No se pudo subir el audio; puedes pegar una URL directa.',
      });
    } finally {
      setUploadingMedia(false);
    }
  };

  const handlePreviewSound = async () => {
    if (soundUrl.trim()) {
      const res = await playNotificationAudio(soundUrl.trim());
      if (!res.played) playOrResumeSound('success');
      return;
    }
    playOrResumeSound('success');
  };

  const handleSendCustomNotification = async (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    const cleanRecipient = recipientEmail.trim().toLowerCase();

    if (!cleanTitle) {
      setFeedback({ type: 'err', text: 'Escribe un título para la notificación.' });
      return;
    }
    if (audienceMode === 'single' && !cleanRecipient) {
      setFeedback({ type: 'err', text: 'Indica o elige el correo del cliente destinatario.' });
      return;
    }

    setSending(true);
    setFeedback(null);
    try {
      const eventKey = `admin_custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const payload = {
        event_key: eventKey,
        recipient_email: audienceMode === 'single' ? cleanRecipient : null,
        audience: audienceMode === 'single' ? 'user' : 'broadcast',
        category,
        title: cleanTitle,
        body: cleanBody || 'Tienes un aviso nuevo de Market Colombia.',
        image_url: imageUrl.trim() || DEFAULT_ICON_URL,
        sound_url: soundUrl.trim() || null,
        target_url: targetUrl.trim() || '/perfil?tab=notifications',
        metadata: { sent_by: 'admin_leader', groupKey: `custom_${category}` },
        is_read: false,
      };

      const { error } = await supabase.from('notifications').insert([payload]);
      if (error) throw error;

      if (typeof onNotifyEvent === 'function') {
        onNotifyEvent({
          dedupId: eventKey,
          category,
          groupKey: `custom_${category}`,
          title: payload.title,
          body: payload.body,
          image_url: payload.image_url,
          sound_url: payload.sound_url || '',
          target_url: payload.target_url,
          recipient_email: payload.recipient_email,
          audience: payload.audience,
          persist: false,
        });
      }

      setTitle('');
      setBody('');
      setFeedback({
        type: 'ok',
        text:
          audienceMode === 'single'
            ? `Notificación enviada a ${cleanRecipient}.`
            : 'Notificación difundida a todos los clientes.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Error al enviar la notificación.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleReplyAndResolve = async (item) => {
    const draft = (mailboxReplyDrafts[item.id] ?? item.admin_reply ?? '').trim();
    setReplyingId(item.id);
    try {
      if (typeof onReplyMailbox === 'function') {
        await onReplyMailbox(item.id, draft);
      } else {
        await supabase
          .from('store_mailbox')
          .update({ admin_reply: draft, status: 'Resuelto' })
          .eq('id', item.id);
        if (typeof onUpdateMailboxStatus === 'function') {
          await onUpdateMailboxStatus(item.id, 'Resuelto');
        }
      }

      const buyerEmail = (item?.sender_email || item?.buyer_email || '').trim().toLowerCase();
      if (buyerEmail) {
        const eventKey = `mailbox_reply_${item.id}_${Date.now()}`;
        await supabase.from('notifications').upsert(
          [
            {
              event_key: eventKey,
              recipient_email: buyerEmail,
              audience: 'user',
              category: 'mailbox',
              title: `Respuesta del buzón: ${item.subject || item.title || 'Tu mensaje'}`,
              body: draft || 'El administrador marcó tu mensaje como resuelto.',
              image_url: DEFAULT_ICON_URL,
              target_url: '/perfil?tab=notifications',
              metadata: { mailbox_id: item.id, groupKey: `mailbox_${item.id}` },
              is_read: false,
            },
          ],
          { onConflict: 'event_key', ignoreDuplicates: true }
        );
      }

      if (typeof onRefreshMailbox === 'function') {
        await onRefreshMailbox();
      }
      setFeedback({ type: 'ok', text: 'Respuesta guardada y enviada al buzón del cliente.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err?.message || 'No se pudo enviar la respuesta.' });
    } finally {
      setReplyingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compositor de notificación personalizada */}
      <form
        onSubmit={handleSendCustomNotification}
        className="mc-holo-panel rounded-3xl p-5 space-y-4 border border-[#F2C14E]/30"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-extrabold text-white">
              Enviar notificación personalizada
            </h3>
            <p className="text-xs text-slate-300">
              Con imagen, sonido propio, mensaje y destino al abrir.
            </p>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-700">
            <button
              type="button"
              onClick={() => setAudienceMode('broadcast')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                audienceMode === 'broadcast'
                  ? 'bg-[#F2C14E] text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Todos
            </button>
            <button
              type="button"
              onClick={() => setAudienceMode('single')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                audienceMode === 'single'
                  ? 'bg-[#F2C14E] text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5" /> Un cliente
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {audienceMode === 'single' && (
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-300">
                Correo del cliente
              </label>
              <input
                type="email"
                list="mc-known-buyers"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="cliente@correo.com"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
              <datalist id="mc-known-buyers">
                {knownBuyers.map((email) => (
                  <option key={email} value={email} />
                ))}
              </datalist>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-300">Categoría</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            >
              <option value="promo">Promoción / Novedad</option>
              <option value="orders">Pedidos</option>
              <option value="shipments">Envíos</option>
              <option value="returns">Devoluciones / Reembolsos</option>
              <option value="mailbox">Buzón / Soporte</option>
              <option value="security">Seguridad</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-300">Ruta al abrir</label>
            <input
              type="text"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="/perfil?tab=notifications"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título de la notificación (ej. ¡Oferta relámpago en Colombia!)"
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Mensaje personalizado para el cliente..."
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[#F2C14E] shrink-0" />
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="URL de imagen o miniatura (opcional)"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
              {uploadingMedia ? '...' : 'Subir'}
              <input
                type="file"
                accept="image/*"
                onChange={handleUploadImage}
                className="hidden"
                disabled={uploadingMedia}
              />
            </label>
          </div>

          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#F2C14E] shrink-0" />
            <input
              type="url"
              value={soundUrl}
              onChange={(e) => setSoundUrl(e.target.value)}
              placeholder="URL de sonido MP3/WAV (opcional)"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
              Audio
              <input
                type="file"
                accept="audio/*"
                onChange={handleUploadSound}
                className="hidden"
                disabled={uploadingMedia}
              />
            </label>
            <button
              type="button"
              onClick={handlePreviewSound}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-[#F2C14E] shrink-0"
            >
              Probar
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {feedback ? (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                feedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4" />}
              {feedback.text}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">
              Máximo {MAX_SOUND_DURATION_SEC}s en audios personalizados.
            </span>
          )}

          <button
            type="submit"
            disabled={sending || uploadingMedia}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F2C14E] hover:bg-amber-400 text-slate-950 text-xs font-extrabold disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {sending ? 'Enviando...' : 'Enviar notificación'}
          </button>
        </div>
      </form>

      {/* Cabecera del buzón */}
      <div className="mc-holo-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold text-white">
          Buzón de sugerencias y avisos ({filteredMailboxItems.length}/{mailboxItems.length})
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={mailboxSearch}
            onChange={(e) => setMailboxSearch(e.target.value)}
            placeholder="Buscar por asunto, correo, tipo o mensaje..."
            className="w-60 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={onRefreshMailbox}
            className="text-xs font-bold bg-slate-800 border border-slate-700 text-white px-3 py-1.5 rounded-xl hover:bg-slate-700"
          >
            Actualizar buzón
          </button>
        </div>
      </div>

      {filteredMailboxItems.length === 0 ? (
        <div className="mc-holo-panel rounded-3xl p-10 text-center text-sm text-slate-300">
          {mailboxItems.length === 0
            ? 'Aún no hay sugerencias ni avisos en el buzón.'
            : 'No hay avisos que coincidan con la búsqueda.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMailboxItems.map((m) => {
            const subjectText = m?.subject || m?.title || m?.topic || 'Sin asunto';
            const senderLabel = m?.sender_name || m?.buyer_name || 'Visitante';
            const emailLabel = m?.sender_email || m?.buyer_email || '';
            return (
              <div
                key={m.id}
                className="mc-holo-panel mc-holo-3d-card rounded-2xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-slate-800 text-sky-200 border border-slate-700">
                        {m.kind || 'Sugerencia'}
                      </span>
                      <span className="text-xs font-bold text-white">{senderLabel}</span>
                      {emailLabel && (
                        <span className="text-xs text-slate-400">({emailLabel})</span>
                      )}
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          m.status === 'Resuelto'
                            ? 'bg-emerald-500/15 text-emerald-200'
                            : 'bg-amber-400/15 text-amber-200'
                        }`}
                      >
                        {m.status || 'Nuevo'}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-[#F2C14E] pt-1">
                      Asunto: {subjectText}
                    </p>
                    <p className="text-sm text-slate-200">{m.message}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMailboxStatus(
                          m.id,
                          m.status === 'Resuelto' ? 'Nuevo' : 'Resuelto'
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
                    >
                      {m.status === 'Resuelto' ? 'Marcar nuevo' : 'Marcar resuelto'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMailboxItem(m.id)}
                      className="p-2 rounded-lg bg-rose-500/15 text-rose-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={mailboxReplyDrafts[m.id] ?? m.admin_reply ?? ''}
                    onChange={(e) =>
                      setMailboxReplyDrafts((prev) => ({
                        ...prev,
                        [m.id]: e.target.value,
                      }))
                    }
                    placeholder="Respuesta oficial para el comprador..."
                    className="flex-1 rounded-xl border border-slate-700 px-3 py-2 text-xs bg-slate-900 text-white"
                  />
                  <button
                    type="button"
                    disabled={replyingId === m.id}
                    onClick={() => handleReplyAndResolve(m)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2C14E] text-slate-950 text-xs font-extrabold disabled:opacity-50"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    {replyingId === m.id ? 'Enviando...' : 'Responder y resolver'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
