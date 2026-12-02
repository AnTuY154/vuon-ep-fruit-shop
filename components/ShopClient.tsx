'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Product } from '@/lib/types';
import { formatVND } from '@/lib/types';
import { optimizeUrl } from '@/lib/cloudinary';

const FREE_SHIP = 300000;
const SHIP = 20000;

// Ảnh hero phong cách B: mâm táo đỏ Đà Lạt trên khay đồng (ảnh thật, Wikimedia Commons — "Mâm ngũ quả (táo đỏ Đà Lạt), Tết 2022").
const HERO_IMG = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/M%C3%A2m_ng%C5%A9_qu%E1%BA%A3_%28t%C3%A1o_%C4%91%E1%BB%8F_%C4%90%C3%A0_L%E1%BA%A1t%29%2C_T%E1%BA%BFt_2022_%283%29.jpg/1280px-M%C3%A2m_ng%C5%A9_qu%E1%BA%A3_%28t%C3%A1o_%C4%91%E1%BB%8F_%C4%90%C3%A0_L%E1%BA%A1t%29%2C_T%E1%BA%BFt_2022_%283%29.jpg';

/**
 * Shop Góc Quả — phong cách 23 "Sang trọng gần gũi".
 * - Sang trọng: nền be ấm, thẻ kem, viền vàng mảnh, chữ serif, khoảng trắng rộng, tiết chế.
 * - Gần gũi/quen thuộc: bố cục quen thuộc (tìm kiếm, danh mục, giỏ hàng), ảnh thật làm chủ đạo,
 *   không banner chào hỏi, không icon trang trí — sự quen thuộc đến từ sự nhất quán và ấm áp,
 *   không phải từ lời chào (hiệu ứng mere exposure: càng quen càng tin).
 * - Card chỉ hiện ảnh, không icon/emoji. Mua theo quả khi món đó có giá/quả.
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
  const [detailImg, setDetailImg] = useState(0);
  const [detailQty, setDetailQty] = useState(1);
  const [detailUnit, setDetailUnit] = useState('');
  const [selUnit, setSelUnit] = useState<Record<string, string>>({});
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
  const chosenUnit = (p: Product) => selUnit[p.id] || p.unit;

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
        <div className="search"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm xoài, cam, dâu tây…" aria-label="Tìm trái cây" /></div>
        <a className="btn btn-ghost btn-sm" href="/admin">Quản lý (Admin)</a>
        <button className="btn cart-btn" onClick={() => setCartOpen(true)}>Giỏ hàng <span className="cart-count">{cartCount}</span></button>
      </div></header>
      <div className="rule-double" aria-hidden="true" />

      <main className="container">
        <section className="hero" aria-label="Mâm lễ cúng tổ tiên">
          <img src={optimizeUrl(HERO_IMG, 1200)} alt="Táo đỏ Đà Lạt trên khay đồng" />
          <div className="hero-cap">
            <p className="hero-title serif">Mâm lễ cúng tổ tiên</p>
            <p>Mâm ngũ quả truyền thống · Đặt theo yêu cầu</p>
          </div>
        </section>
        <section className="intro">
          <h1 className="serif">Trái cây tươi theo mùa</h1>
          <p>Ba mươi năm gắn bó với trái cây, chúng tôi hiểu rằng một mâm quả không chỉ là trái cây — đó là tấm lòng dâng lên trong những dịp quan trọng nhất. Mỗi quả ở Góc Quả đều được chọn kỹ bằng kinh nghiệm, để mâm cúng, giỏ quà hay mâm lễ đến tay bạn đều tươi ngon và trang trọng như ý.</p>
          <p className="meta">Giao tận nơi theo ngày bạn chọn · Giá rõ ràng theo cân hoặc theo quả.</p>
        </section>

        <div className="chips"><label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>Danh mục:
          <select value={catId} onChange={(e) => setCatId(e.target.value)} style={{ width: 'auto', minWidth: 220 }} aria-label="Chọn danh mục">
            <option value="all">Tất cả danh mục</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
          <span className="meta" style={{ alignSelf: 'center' }}>{filtered.length} mặt hàng</span></div>
        {loading ? <p>Đang tải trái cây…</p> : filtered.length === 0 ? <p>Không tìm thấy mặt hàng nào khớp. Thử từ khóa khác nhé.</p> : (
          <div className="grid" id="san-pham">{filtered.map((p) => {
            const sel = chosenUnit(p);
            const img = p.images?.[0] || p.image;
            return (
            <article className="card" key={p.id}>
              <button type="button" className="card-img" onClick={() => openDetail(p)} aria-label={`Xem chi tiết ${p.name}`}>
                {p.tag && <span className="badge">{p.tag}</span>}
                {img ? <img src={optimizeUrl(img, 600)} alt={p.name} loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  : <span className="img-ph"><span>{p.name}</span></span>}
              </button>
              <div className="card-body">
                <h3>{p.name}</h3>
                <div className="meta">{p.origin} · Mùa {p.season} · ★ {p.rating} · Còn {p.stock} {p.unit}</div>
                <p className="meta desc">{p.desc}</p>
                <div className="price-row"><span className="price">{formatVND(unitPrice(p, sel))}<span className="per"> /{sel}</span></span>{p.oldPrice && sel === p.unit ? <span className="old">{formatVND(p.oldPrice)}</span> : null}</div>
                {hasFruitOption(p) && (
                  <div className="unit-pills" role="group" aria-label={`Chọn đơn vị cho ${p.name}`}>
                    <button type="button" className={sel === p.unit ? 'pill-unit active' : 'pill-unit'} onClick={() => setSelUnit((s) => ({ ...s, [p.id]: p.unit }))}>{p.unit}</button>
                    <button type="button" className={sel === 'quả' ? 'pill-unit active' : 'pill-unit'} onClick={() => setSelUnit((s) => ({ ...s, [p.id]: 'quả' }))}>quả</button>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => add(p.id, sel, 1)} disabled={p.stock === 0}>{p.stock === 0 ? 'Hết hàng' : 'Thêm vào giỏ'}</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => openDetail(p)}>Xem</button>
                </div>
              </div>
            </article>
            );
          })}</div>
        )}
        <section className="mam-box" aria-label="Đặt mâm lễ theo yêu cầu">
          <h2 className="serif">Đặt mâm lễ theo yêu cầu</h2>
          <p>Nhận sắp mâm cúng theo truyền thống — chọn quả rồi ghi chú “xếp mâm cúng” khi đặt hàng, shop sẽ sắp mâm và giao cùng đơn của bạn.</p>
          <a className="btn" href="#san-pham">Chọn quả để sắp mâm</a>
        </section>
      </main>

      <footer className="footer"><div className="container">
        <b className="serif" style={{ fontSize: 22 }}>Góc Quả</b>
        <p>30 năm kinh nghiệm chọn quả — để mỗi mâm cúng, giỏ quà đến tay bạn đều tươi ngon, trang trọng và xứng đáng với dịp quan trọng.<br />Đặt hàng online — đơn được lưu vào sổ bán hàng. Chủ shop quản lý mặt hàng tại <a href="/admin">/admin</a>.</p>
      </div></footer>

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
