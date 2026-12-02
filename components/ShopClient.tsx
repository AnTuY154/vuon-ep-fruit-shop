'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Product } from '@/lib/types';
import { formatVND } from '@/lib/types';
import { optimizeUrl } from '@/lib/cloudinary';

const FREE_SHIP = 300000;
const SHIP = 20000;

// Ảnh hero phong cách B: mâm táo đỏ Đà Lạt trên khay đồng (ảnh thật, Wikimedia Commons — "Mâm ngũ quả (táo đỏ Đà Lạt), Tết 2022").
const HERO_IMG = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/M%C3%A2m_ng%C5%A9_qu%E1%BA%A3_%28t%C3%A1o_%C4%91%E1%BB%8F_%C4%90%C3%A0_L%E1%BA%A1t%29%2C_T%E1%BA%BFt_2022_%283%29.jpg/960px-M%C3%A2m_ng%C5%A9_qu%E1%BA%A3_%28t%C3%A1o_%C4%91%E1%BB%8F_%C4%90%C3%A0_L%E1%BA%A1t%29%2C_T%E1%BA%BFt_2022_%283%29.jpg';

/**
 * Shop Góc Quả — phong cách 23 "Sang trọng gần gũi".
 * - Sang trọng: nền be ấm, thẻ kem, viền vàng mảnh, chữ serif, khoảng trắng rộng, tiết chế.
 * - Gần gũi/quen thuộc: bố cục quen thuộc (tìm kiếm, danh mục, giỏ hàng), ảnh thật làm chủ đạo,
 *   không banner chào hỏi, không icon trang trí — sự quen thuộc đến từ sự nhất quán và ấm áp,
 *   không phải từ lời chào (hiệu ứng mere exposure: càng quen càng tin).
 * - Card chỉ hiện ảnh, không icon/emoji. Mua theo quả khi món đó có giá/quả.
 * - Bấm vào thẻ sản phẩm mở modal chi tiết để khách chọn đơn vị + số lượng rồi mới thêm
 *   (không thêm thẳng từ thẻ nữa) — đúng ảnh demo B Anh chốt 02/12.
 * - Thẻ vẫn giữ 1 dòng thông tin gọn (xuất xứ · còn bao nhiêu) để khách không mất thông tin.
 * - Header căn giữa + icon tìm kiếm/giỏ, tiêu đề mục có hoa sen, khung mâm lễ góc trang trí,
 *   bottom nav riêng cho mobile; nút Admin chỉ còn ở chân trang.
 */

// Giỏ: key "id::unit" — 1 món có thể mua cả theo kg lẫn theo quả.
type Cart = Record<string, number>;
const cartKey = (id: string, unit: string) => `${id}::${unit}`;
function parseKey(k: string): [string, string | null] {
  const i = k.indexOf('::');
  return i < 0 ? [k, null] : [k.slice(0, i), k.slice(i + 2)];
}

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
  const [searchOpen, setSearchOpen] = useState(false);
  const [detailImg, setDetailImg] = useState(0);
  const [detailQty, setDetailQty] = useState(1);
  const [detailUnit, setDetailUnit] = useState('');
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (success) setSuccess(null);
      else if (checkoutOpen) setCheckoutOpen(false);
      else if (cartOpen) setCartOpen(false);
      else if (detail) setDetail(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [success, checkoutOpen, cartOpen, detail]);

  const slugify = (t: string) => t.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const cats = useMemo(() => categories.length ? categories : Array.from(new Set(products.map((p) => p.category))).map((name) => ({ id: slugify(name), name })), [categories, products]);
  const filtered = products.filter((p) =>
    (catId === 'all' || slugify(p.category) === catId) &&
    (q.trim() === '' || (p.name + p.origin + p.desc).toLowerCase().includes(q.toLowerCase())));

  // Giá theo đơn vị khách chọn: "quả" chỉ khi món đó có giá/quả.
  const hasFruitOption = (p: Product) => !!p.pricePerFruit && p.unit !== 'quả';
  const unitPrice = (p: Product, unit: string) => (unit === 'quả' && p.pricePerFruit ? p.pricePerFruit : p.price);

  const cartItems = Object.entries(cart).map(([key, qty]) => {
    const [id, unit] = parseKey(key);
    const p = products.find((x) => x.id === id);
    if (!p) return null;
    const u = unit || p.unit;
    return { p, qty, unit: u, price: unitPrice(p, u), key };
  }).filter((x): x is NonNullable<typeof x> => !!x);
  const subtotal = cartItems.reduce((s, x) => s + x.price * x.qty, 0);
  const ship = subtotal === 0 || subtotal >= FREE_SHIP ? 0 : SHIP;
  const cartCount = cartItems.reduce((s, x) => s + x.qty, 0);

  function add(id: string, unit: string, qty = 1) {
    const k = cartKey(id, unit);
    setCart((c) => ({ ...c, [k]: (c[k] || 0) + qty }));
  }
  function setQty(key: string, qty: number) {
    setCart((c) => { const n = { ...c }; if (qty <= 0) delete n[key]; else n[key] = qty; return n; });
  }
  function openDetail(p: Product) { setDetail(p); setDetailQty(1); setDetailImg(0); setDetailUnit(p.unit); }
  async function submitOrder(e: React.FormEvent) {
    e.preventDefault(); setError(''); setSubmitting(true);
    try {
      const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, items: cartItems.map((x) => ({ id: x.p.id, qty: x.qty, unit: x.unit })) }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Đặt hàng thất bại.');
      setSuccess({ id: d.order.id, total: d.order.total, sheetMsg: d.sheet?.message || '' });
      setCart({}); setCheckoutOpen(false); setCartOpen(false);
    } catch (err) { setError((err as Error).message); } finally { setSubmitting(false); }
  }
  const today = new Date().toISOString().slice(0, 10);
  const detailMaxQty = detail ? (detailUnit === 'quả' ? 99 : Math.max(1, detail.stock)) : 1;

  return (
    <div>
      <header className="topbar"><div className="container topbar-in">
        <a className="logo serif" href="/"><img src="/logo.svg" alt="Góc Quả" width="34" height="34" />Góc Quả<span>.</span></a>
        <div className="topbar-icons">
          <button type="button" className="icon-btn" onClick={() => setSearchOpen((v) => !v)} aria-label="Tìm trái cây" aria-expanded={searchOpen}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg></button>
          <button type="button" className="icon-btn cart-btn" onClick={() => setCartOpen(true)} aria-label="Mở giỏ hàng"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4h2l2.4 12.2A2 2 0 0 0 9.4 18h7.9a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="21" r="1.4" /><circle cx="18" cy="21" r="1.4" /></svg>{cartCount > 0 && <span className="cart-count">{cartCount}</span>}</button>
        </div>
      </div>
      {searchOpen && <div className="container search-row"><div className="search"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm xoài, cam, dâu tây…" aria-label="Tìm trái cây" autoFocus /></div></div>}
      </header>
      <div className="rule-double" aria-hidden="true" />

      <main className="container">
        <section className="hero" aria-label="Mâm lễ cúng tổ tiên">
          <img src={optimizeUrl(HERO_IMG, 1200)} alt="Táo đỏ Đà Lạt trên khay đồng" />
          <div className="hero-cap">
            <p className="hero-title serif">Mâm lễ cúng tổ tiên</p>
            <p className="hero-sub">Mâm ngũ quả truyền thống · Đặt theo yêu cầu</p>
          </div>
        </section>
        <div className="sec-head">
          <span className="lotus" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.5c2 2.8 2 5.8 0 8.2-2-2.4-2-5.4 0-8.2z" /><path d="M4.8 8.2c2.6 1.2 4.3 3.3 4.7 5.9-2.6-.4-4.3-2.2-4.7-5.9z" /><path d="M19.2 8.2c-2.6 1.2-4.3 3.3-4.7 5.9 2.6-.4 4.3-2.2 4.7-5.9z" /><path d="M3.5 15.8c3.2 2.6 13.8 2.6 17 0-2.8 2.2-14.2 2.2-17 0z" /></svg></span>
          <h1 className="serif">Trái cây tươi theo mùa</h1>
          <button type="button" className="see-all" onClick={() => { setQ(''); setCatId('all'); }}>Xem tất cả ›</button>
        </div>

        <div className="chips"><label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>Danh mục:
          <select id="cat-select" value={catId} onChange={(e) => setCatId(e.target.value)} style={{ width: 'auto', minWidth: 220 }} aria-label="Chọn danh mục">
            <option value="all">Tất cả danh mục</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
          <span className="meta" style={{ alignSelf: 'center' }}>{filtered.length} mặt hàng</span></div>
        {loading ? <p>Đang tải trái cây…</p> : filtered.length === 0 ? <p>Không tìm thấy mặt hàng nào khớp. Thử từ khóa khác nhé.</p> : (
          <div className="grid" id="san-pham">{filtered.map((p) => {
            const img = p.images?.[0] || p.image;
            return (
            <article className="card" key={p.id} onClick={() => { if (p.stock !== 0) openDetail(p); }} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && p.stock !== 0) { e.preventDefault(); openDetail(p); } }} tabIndex={p.stock === 0 ? -1 : 0} role="button" aria-label={`Xem chi tiết ${p.name}`}>
              <div className="card-img">
                {p.tag && <span className="badge">{p.tag}</span>}
                {img ? <img src={optimizeUrl(img, 600)} alt={p.name} loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  : <span className="img-ph"><span>{p.name}</span></span>}
              </div>
              <div className="card-body">
                <h3>{p.name}</h3>
                <div className="price-row"><span className="price">{formatVND(p.price)}<span className="per"> /{p.unit}</span></span></div>
                {p.stock === 0 ? <div className="card-info">Hết hàng</div> : <div className="card-info">{p.origin} · Còn {p.stock} {p.unit}</div>}
              </div>
            </article>
            );
          })}</div>
        )}
        <section className="mam-box" id="mam-le" aria-label="Đặt mâm lễ theo yêu cầu">
          <h2 className="serif">Đặt mâm lễ theo yêu cầu</h2>
          <p>Nhận sắp mâm cúng theo truyền thống — chọn quả rồi ghi chú “xếp mâm cúng” khi đặt hàng, shop sẽ sắp mâm và giao cùng đơn của bạn.</p>
          <a className="btn" href="#san-pham">Chọn quả để sắp mâm →</a>
        </section>
      </main>

      <footer className="footer"><div className="container">
        <b className="serif" style={{ fontSize: 22 }}>Góc Quả</b>
        <p>30 năm kinh nghiệm chọn quả — để mỗi mâm cúng, giỏ quà đến tay bạn đều tươi ngon, trang trọng và xứng đáng với dịp quan trọng.<br />Đặt hàng online — đơn được lưu vào sổ bán hàng. Chủ shop quản lý mặt hàng tại <a href="/admin">/admin</a>.</p>
      </div></footer>

      <nav className="bottomnav" aria-label="Điều hướng chính">
        <a href="/" className="active" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" /></svg>Trang chủ</a>
        <button type="button" onClick={() => { document.getElementById('cat-select')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); document.getElementById('cat-select')?.focus({ preventScroll: true }); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></svg>Danh mục</button>
        <a href="#mam-le"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="8" cy="10" r="2" /><circle cx="12" cy="8" r="2" /><circle cx="16" cy="10" r="2" /><ellipse cx="12" cy="14.5" rx="8" ry="3" /><path d="M12 17.5V20M8.5 20h7" /></svg>Lễ Phẩm</a>
        <button type="button" onClick={() => setCartOpen(true)} aria-label="Mở giỏ hàng"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4h2l2.4 12.2A2 2 0 0 0 9.4 18h7.9a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="21" r="1.4" /><circle cx="18" cy="21" r="1.4" /></svg>Giỏ hàng{cartCount > 0 && <span className="cart-count">{cartCount}</span>}</button>
        <a href="/admin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1.2-3.2 3.8-5 7-5s5.8 1.8 7 5" /></svg>Quản lý</a>
      </nav>

      {detail && (
        <div className="modal" role="dialog" aria-label={detail.name}><div className="overlay" onClick={() => setDetail(null)} />
          <div className="modal-card">
            <button className="btn btn-ghost btn-sm" style={{ float: 'right' }} onClick={() => setDetail(null)}>Đóng</button>
            {(() => { const dImgs = (detail.images?.length ? detail.images : detail.image ? [detail.image] : []); return dImgs.length ? (<div>
              <img src={optimizeUrl(dImgs[Math.min(detailImg, dImgs.length - 1)], 800)} alt={detail.name} style={{ width: '100%', borderRadius: 16, display: 'block' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              {dImgs.length > 1 && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>{dImgs.map((u, i) => (
                <button key={i} type="button" onClick={() => setDetailImg(i)} aria-label={`Xem ảnh ${i + 1} của ${detail.name}`} aria-pressed={i === detailImg} style={{ width: 64, height: 64, padding: 0, borderRadius: 10, overflow: 'hidden', cursor: 'pointer', border: i === detailImg ? '2px solid var(--gold)' : '2px solid transparent', opacity: i === detailImg ? 1 : 0.7 }}><img src={optimizeUrl(u, 200)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></button>
              ))}</div>}
            </div>) : (<div className="img-ph big"><span>{detail.name}</span></div>); })()}
            <h2 className="serif" style={{ margin: '10px 0 4px' }}>{detail.name}</h2>
            <p className="meta">{detail.origin} · Mùa {detail.season} · ★ {detail.rating} · Còn {detail.stock} {detail.unit}</p>
            <p>{detail.desc}</p>
            <p className="price">{formatVND(unitPrice(detail, detailUnit))} <span className="per">/{detailUnit}</span> {detail.oldPrice && detailUnit === detail.unit ? <span className="old">{formatVND(detail.oldPrice)}</span> : null}</p>
            {hasFruitOption(detail) && (
              <div className="unit-pills" role="group" aria-label={`Chọn đơn vị cho ${detail.name}`}>
                <button type="button" className={detailUnit === detail.unit ? 'pill-unit active' : 'pill-unit'} onClick={() => { setDetailUnit(detail.unit); setDetailQty(1); }}>{detail.unit}</button>
                <button type="button" className={detailUnit === 'quả' ? 'pill-unit active' : 'pill-unit'} onClick={() => { setDetailUnit('quả'); setDetailQty(1); }}>quả</button>
              </div>
            )}
            <div className="qty"><button onClick={() => setDetailQty(Math.max(1, detailQty - 1))}>−</button><b>{detailQty} {detailUnit}</b><button onClick={() => setDetailQty(Math.min(detailMaxQty, detailQty + 1))}>＋</button>
              <span style={{ marginLeft: 'auto', fontWeight: 800 }}>{formatVND(unitPrice(detail, detailUnit) * detailQty)}</span></div>
            <button className="btn" style={{ width: '100%', marginTop: 16 }} onClick={() => { add(detail.id, detailUnit, detailQty); setDetail(null); setCartOpen(true); }}>Thêm {detailQty} {detailUnit} vào giỏ</button>
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="drawer"><div className="overlay" onClick={() => setCartOpen(false)} />
          <aside className="panel" aria-label="Giỏ hàng">
            <h2 className="serif">Giỏ hàng của bạn</h2>
            {cartItems.length === 0 ? <p>Giỏ đang trống. Chọn vài loại quả tươi nhé.</p> : <>
              {cartItems.map(({ p, qty, unit, price, key }) => {
                const thumb = p.images?.[0] || p.image;
                return (
                <div className="line-item" key={key}>
                  {thumb ? <img className="thumb" src={optimizeUrl(thumb, 200)} alt={p.name} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                    : <span className="thumb-ph">{p.name.charAt(0)}</span>}
                  <div style={{ flex: 1 }}><b>{p.name}</b><br /><span className="meta">{formatVND(price)} /{unit}</span></div>
                  <div className="qty"><button onClick={() => setQty(key, qty - 1)}>−</button><b>{qty}</b><button onClick={() => setQty(key, qty + 1)}>＋</button></div>
                  <b style={{ minWidth: 80, textAlign: 'right' }}>{formatVND(price * qty)}</b>
                </div>
                );
              })}
              <div className="total-row"><span>Tạm tính</span><b>{formatVND(subtotal)}</b></div>
              <div className="total-row"><span>Phí ship {subtotal >= FREE_SHIP ? '(miễn phí)' : ''}</span><b>{ship === 0 ? 'Miễn phí' : formatVND(ship)}</b></div>
              <div className="total-row big"><span>Tổng cộng</span><span>{formatVND(subtotal + ship)}</span></div>
              <p className="meta">Miễn phí ship cho đơn từ {formatVND(FREE_SHIP)}.</p>
              <button className="btn" style={{ width: '100%', marginTop: 14 }} onClick={() => { setCartOpen(false); setCheckoutOpen(true); }}>Đặt hàng →</button>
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
              <button className="btn" style={{ width: '100%' }} disabled={submitting}>{submitting ? 'Đang gửi đơn…' : `Xác nhận đặt hàng — ${formatVND(subtotal + ship)}`}</button>
              <button type="button" className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={() => setCheckoutOpen(false)}>Quay lại giỏ</button>
            </form>
          </div>
        </div>
      )}

      {success && (
        <div className="modal"><div className="overlay" onClick={() => setSuccess(null)} />
          <div className="modal-card"><div className="ok-box">
            <div className="ok-mark">✓</div>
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
