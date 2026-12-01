'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Product } from '@/lib/types';
import { formatVND } from '@/lib/types';
import { optimizeUrl } from '@/lib/cloudinary';

type Cart = Record<string, number>;
const FREE_SHIP = 300000;
const SHIP = 20000;

export default function Shop({ initialProducts }: { initialProducts: Product[] }) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [catId, setCatId] = useState('all');
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [cart, setCart] = useState<Cart>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [detail, setDetail] = useState<Product | null>(null);
  const [detailImg, setDetailImg] = useState(0);
  const [detailQty, setDetailQty] = useState(1);
  const [form, setForm] = useState({ customerName: '', phone: '', address: '', deliveryDate: '', paymentMethod: 'COD' as 'COD' | 'Chuyển khoản' | 'SePay QR', note: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{ id: string; total: number; sheetMsg: string } | null>(null);

  useEffect(() => {
    fetch('/api/products').then((r) => r.json()).then((d) => { setProducts(d.products || []); setLoading(false); })
      .catch(() => setLoading(false));
    fetch('/api/categories').then((r) => r.json()).then((d) => setCategories(d.categories || [])).catch(() => {});
    try { setCart(JSON.parse(localStorage.getItem('ve-cart') || '{}')); } catch {}
  }, []);
  useEffect(() => { localStorage.setItem('ve-cart', JSON.stringify(cart)); }, [cart]);

  const slugify = (t: string) => t.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const cats = useMemo(() => categories.length ? categories : Array.from(new Set(products.map((p) => p.category))).map((name) => ({ id: slugify(name), name })), [categories, products]);
  const filtered = products.filter((p) =>
    (catId === 'all' || slugify(p.category) === catId) &&
    (q.trim() === '' || (p.name + p.origin + p.desc).toLowerCase().includes(q.toLowerCase())));
  const cartItems = Object.entries(cart).map(([id, qty]) => ({ p: products.find((x) => x.id === id)!, qty })).filter((x) => x.p);
  const subtotal = cartItems.reduce((s, x) => s + x.p.price * x.qty, 0);
  const ship = subtotal === 0 || subtotal >= FREE_SHIP ? 0 : SHIP;
  const cartCount = cartItems.reduce((s, x) => s + x.qty, 0);

  function add(id: string, qty = 1) { setCart((c) => ({ ...c, [id]: (c[id] || 0) + qty })); }
  function setQty(id: string, qty: number) {
    setCart((c) => { const n = { ...c }; if (qty <= 0) delete n[id]; else n[id] = qty; return n; });
  }
  async function submitOrder(e: React.FormEvent) {
    e.preventDefault(); setError(''); setSubmitting(true);
    try {
      const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, items: cartItems.map((x) => ({ id: x.p.id, qty: x.qty })) }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Đặt hàng thất bại.');
      setSuccess({ id: d.order.id, total: d.order.total, sheetMsg: d.sheet?.message || '' });
      setCart({}); setCheckoutOpen(false); setCartOpen(false);
    } catch (err) { setError((err as Error).message); } finally { setSubmitting(false); }
  }
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <header className="topbar"><div className="container topbar-in">
        <a className="logo serif" href="/">🍊 Vườn Ép<span>.</span></a>
        <div className="search"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm xoài, cam, dâu tây…" aria-label="Tìm trái cây" /></div>
        <a className="btn btn-ghost btn-sm" href="/admin">Quản lý (Admin)</a>
        <button className="btn cart-btn" onClick={() => setCartOpen(true)}>🛒 Giỏ hàng <span className="cart-count">{cartCount}</span></button>
      </div></header>

      <main className="container">
        <section className="hero">
          <h1 className="serif">Trái cây tươi mỗi ngày,<br />hái sáng — giao trong ngày.</h1>
          <p>Chọn quả theo mùa, cân đủ ký, đóng gói cẩn thận. Đặt online 2 phút, đơn tự lưu vào sổ bán hàng — không cần gọi điện chốt đơn.</p>
          <div className="hero-cta"><a className="btn" href="#shop">🛒 Mua ngay</a><span style={{ alignSelf: 'center', fontWeight: 700 }}>Miễn phí ship đơn từ {formatVND(FREE_SHIP)}</span></div>
        </section>

        <section className="trust">
          <div>🌱 <b>Tươi theo mùa</b><br /><span className="meta">Chỉ bán quả đúng vụ, rõ nguồn gốc từng vườn.</span></div>
          <div>⚖️ <b>Cân đủ — đổi trả</b><br /><span className="meta">Quả dập, hỏng được đổi trong ngày giao.</span></div>
          <div>🚚 <b>Giao trong ngày</b><br /><span className="meta">Đặt trước 16h, giao trong ngày. Phí ship {formatVND(SHIP)}.</span></div>
          <div>📋 <b>Đơn lưu sổ ngay</b><br /><span className="meta">Tên, SĐT, mặt hàng, ngày giao — tự vào Google Sheet.</span></div>
        </section>

        <h2 id="shop" className="serif" style={{ fontSize: 30, margin: '6px 0 12px' }}>Hôm nay có gì tươi? 🍎</h2>
        <div className="chips"><label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>Danh mục:
          <select value={catId} onChange={(e) => setCatId(e.target.value)} style={{ width: 'auto', minWidth: 220 }} aria-label="Chọn danh mục">
            <option value="all">Tất cả danh mục</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
          <span className="meta" style={{ alignSelf: 'center' }}>{filtered.length} mặt hàng</span></div>
        {loading ? <p>Đang tải trái cây…</p> : filtered.length === 0 ? <p>Không tìm thấy mặt hàng nào khớp. Thử từ khóa khác nhé.</p> : (
          <div className="grid">{filtered.map((p) => (
            <article className="card" key={p.id}>
              <div className="card-img" onClick={() => { setDetail(p); setDetailQty(1); setDetailImg(0); }} style={{ cursor: 'pointer' }}>
                {p.tag && <span className="badge">{p.tag}</span>}
                {(p.images?.[0] || p.image) ? <img src={optimizeUrl(p.images?.[0] || p.image, 600)} alt={p.name} loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} /> : null}
                <span className="emoji">{p.emoji}</span>
              </div>
              <div className="card-body">
                <h3>{p.name}</h3>
                <div className="meta">📍 {p.origin} · Mùa {p.season} · ⭐ {p.rating} · Còn {p.stock} {p.unit}</div>
                <p className="meta" style={{ margin: 0 }}>{p.desc}</p>
                <div className="price-row"><span className="price">{formatVND(p.price)}<span style={{ fontSize: 13, fontWeight: 600 }}> /{p.unit}</span></span>{p.oldPrice ? <span className="old">{formatVND(p.oldPrice)}</span> : null}</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => add(p.id, 1)} disabled={p.stock === 0}>{p.stock === 0 ? 'Hết hàng' : '＋ Thêm vào giỏ'}</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => { setDetail(p); setDetailQty(1); setDetailImg(0); }}>Xem</button>
                </div>
              </div>
            </article>
          ))}</div>
        )}
      </main>

      <footer className="footer"><div className="container">
        <b className="serif" style={{ fontSize: 22 }}>Vườn Ép — Trái cây tươi mỗi ngày</b>
        <p>Đặt hàng online · Giao trong ngày · Đơn hàng được lưu vào Google Sheet để tiện đối soát.<br />Chủ shop quản lý mặt hàng tại <a href="/admin">/admin</a>.</p>
      </div></footer>

      {detail && (
        <div className="modal" role="dialog" aria-label={detail.name}><div className="overlay" onClick={() => setDetail(null)} />
          <div className="modal-card">
            <button className="btn btn-ghost btn-sm" style={{ float: 'right' }} onClick={() => setDetail(null)}>✕ Đóng</button>
            {(() => { const dImgs = (detail.images?.length ? detail.images : detail.image ? [detail.image] : []); return dImgs.length ? (<div>
              <img src={optimizeUrl(dImgs[Math.min(detailImg, dImgs.length - 1)], 800)} alt={detail.name} style={{ width: '100%', borderRadius: 16, display: 'block' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              {dImgs.length > 1 && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>{dImgs.map((u, i) => (
                <img key={i} src={optimizeUrl(u, 200)} alt={`${detail.name} ${i + 1}`} onClick={() => setDetailImg(i)} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 10, cursor: 'pointer', border: i === detailImg ? '2px solid var(--terra)' : '2px solid transparent', opacity: i === detailImg ? 1 : 0.7 }} />
              ))}</div>}
            </div>) : (<div style={{ fontSize: 90, textAlign: 'center' }}>{detail.emoji}</div>); })()}
            <h2 className="serif" style={{ margin: '6px 0' }}>{detail.name}</h2>
            <p className="meta">📍 {detail.origin} · Mùa {detail.season} · ⭐ {detail.rating} · Còn {detail.stock} {detail.unit}</p>
            <p>{detail.desc}</p>
            <p className="price">{formatVND(detail.price)} /{detail.unit} {detail.oldPrice ? <span className="old">{formatVND(detail.oldPrice)}</span> : null}</p>
            <div className="qty"><button onClick={() => setDetailQty(Math.max(1, detailQty - 1))}>−</button><b>{detailQty} {detail.unit}</b><button onClick={() => setDetailQty(Math.min(detail.stock, detailQty + 1))}>＋</button>
              <span style={{ marginLeft: 'auto', fontWeight: 800 }}>{formatVND(detail.price * detailQty)}</span></div>
            <button className="btn btn-terra" style={{ width: '100%', marginTop: 16 }} onClick={() => { add(detail.id, detailQty); setDetail(null); setCartOpen(true); }}>🛒 Thêm {detailQty} {detail.unit} vào giỏ</button>
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="drawer"><div className="overlay" onClick={() => setCartOpen(false)} />
          <aside className="panel" aria-label="Giỏ hàng">
            <h2 className="serif">🛒 Giỏ hàng của bạn</h2>
            {cartItems.length === 0 ? <p>Giỏ đang trống. Chọn vài loại quả tươi nhé 🍓</p> : <>
              {cartItems.map(({ p, qty }) => (
                <div className="line-item" key={p.id}><span className="em">{p.emoji}</span>
                  <div style={{ flex: 1 }}><b>{p.name}</b><br /><span className="meta">{formatVND(p.price)} /{p.unit}</span></div>
                  <div className="qty"><button onClick={() => setQty(p.id, qty - 1)}>−</button><b>{qty}</b><button onClick={() => setQty(p.id, qty + 1)}>＋</button></div>
                  <b style={{ minWidth: 80, textAlign: 'right' }}>{formatVND(p.price * qty)}</b>
                </div>
              ))}
              <div className="total-row"><span>Tạm tính</span><b>{formatVND(subtotal)}</b></div>
              <div className="total-row"><span>Phí ship {subtotal >= FREE_SHIP ? '(miễn phí)' : ''}</span><b>{ship === 0 ? 'Miễn phí' : formatVND(ship)}</b></div>
              <div className="total-row big"><span>Tổng cộng</span><span>{formatVND(subtotal + ship)}</span></div>
              <button className="btn btn-terra" style={{ width: '100%', marginTop: 14 }} onClick={() => { setCartOpen(false); setCheckoutOpen(true); }}>Đặt hàng →</button>
            </>}
            <button className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={() => setCartOpen(false)}>Tiếp tục mua</button>
          </aside>
        </div>
      )}

      {checkoutOpen && (
        <div className="modal"><div className="overlay" onClick={() => setCheckoutOpen(false)} />
          <div className="modal-card">
            <h2 className="serif" style={{ marginTop: 0 }}>Thông tin giao hàng</h2>
            <p className="meta">Các mục * là bắt buộc — đơn sẽ lưu đúng các thông tin này vào Google Sheet.</p>
            {error && <div className="err">{error}</div>}
            <form onSubmit={submitOrder}>
              <div className="field"><label>Tên người mua *</label><input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder="VD: Nguyễn Văn Anh" required /></div>
              <div className="field"><label>Số điện thoại *</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="VD: 0912345678" inputMode="tel" required /></div>
              <div className="field"><label>Địa chỉ giao hàng *</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Số nhà, đường, phường, quận…" required /></div>
              <div className="field"><label>Ngày giao mong muốn *</label><input type="date" min={today} value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} required /></div>
              <div className="field"><label>Phương thức thanh toán *</label><select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as typeof form.paymentMethod })}><option>COD</option><option>Chuyển khoản</option><option>SePay QR</option></select></div>
              <div className="field"><label>Ghi chú (không bắt buộc)</label><textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="VD: Giao buổi chiều, gọi trước 30 phút…" /></div>
              <div className="total-row big"><span>Tổng thanh toán</span><span>{formatVND(subtotal + ship)}</span></div>
              <p className="meta">Gồm {cartCount} món · Ship {ship === 0 ? 'miễn phí' : formatVND(ship)} · {form.paymentMethod === 'COD' ? 'Thanh toán khi nhận hàng' : 'Đã thanh toán (tạm mặc định thành công)'}</p>
              <button className="btn btn-terra" style={{ width: '100%' }} disabled={submitting}>{submitting ? 'Đang gửi đơn…' : `✅ Xác nhận đặt hàng — ${formatVND(subtotal + ship)}`}</button>
              <button type="button" className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={() => setCheckoutOpen(false)}>Quay lại giỏ</button>
            </form>
          </div>
        </div>
      )}

      {success && (
        <div className="modal"><div className="overlay" onClick={() => setSuccess(null)} />
          <div className="modal-card"><div className="ok-box">
            <div style={{ fontSize: 52 }}>🎉</div>
            <h2 className="serif">Đặt hàng thành công!</h2>
            <p>Mã đơn của bạn: <b>{success.id}</b><br />Tổng tiền: <b>{formatVND(success.total)}</b><br />Shop sẽ gọi xác nhận trước khi giao.</p>
            <p className="meta">{success.sheetMsg}</p>
            <button className="btn" onClick={() => setSuccess(null)}>Tiếp tục mua sắm</button>
          </div></div>
        </div>
      )}
    </div>
  );
}
