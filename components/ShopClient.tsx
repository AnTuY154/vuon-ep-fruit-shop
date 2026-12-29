'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Product } from '@/lib/types';
import { formatVND } from '@/lib/types';
import { optimizeUrl } from '@/lib/cloudinary';
import { SHOP_INFO } from '@/lib/shop-info';
import { createSupabaseBrowserClient, supabaseConfigured } from '@/lib/supabase/client';

/**
 * Shop Góc Quả — phong cách 21 "Tiệm gia đình" (Anh gửi ảnh 03/12, thay thế phong cách B).
 * - Tên shop vẫn là "Góc Quả" (Anh đổi tên 02/12, SEO đã làm theo tên này) — chỉ lấy kiểu chữ
 *   lớn vàng + cành lá của demo, không đổi tên về "Vườn Ép".
 * - Header: chữ thương hiệu lớn vàng + cành lá hai bên; ô tìm kiếm pill luôn hiện; giấy note
 *   cảm ơn dán băng keo + tagline nhà vườn gia đình (không bịa "giao trong ngày" — ghi đúng
 *   "giao theo ngày bạn chọn" vì khách được chọn ngày giao khi đặt hàng).
 * - Thẻ (soi pixel theo ảnh Anh gửi 03/12): ảnh cao, tên nghiêng serif #7a5a28, giá đậm
 *   #6b4a1f (theo đơn vị đang chọn), KHÔNG có dòng xuất xứ/tồn kho trên thẻ — thông tin
 *   đó còn trong modal khi bấm vào thẻ. Pill kg/quả luôn hiện (pill "quả" mờ khi món chưa
 *   có giá/quả trong database — sáng lên ngay khi Anh điền cột Q), không có nhãn trên thẻ
 *   (nhãn chuyển vào modal), nút vàng #c9a24a bo 12px, vừa 1 dòng.
 * - Card nhập thẳng đơn vị + số lượng ngay ngoài list rồi thêm vào giỏ; ảnh sản phẩm
 *   bay về giỏ, badge +số lượng và giỏ nảy nhẹ. Bấm ảnh vẫn mở modal xem chi tiết.
 * - Không còn hero mâm lễ, khung mâm lễ, tiêu đề mục, lọc danh mục (chỉ 5 món — tìm kiếm đủ).
 * - Bottom nav nổi 3 mục: Trang chủ / Đơn hàng (mở giỏ) / Tài khoản khách.
 *   Tài khoản khách dùng Supabase Auth khi đã cấu hình, hồ sơ đồng bộ Postgres/RLS;
 *   chưa đăng nhập thì vẫn lưu localStorage. Admin không có lối vào từ giao diện khách.
 */

// Giỏ: key "id::unit" — 1 món có thể mua cả theo kg lẫn theo quả.
type Cart = Record<string, number>;
const cartKey = (id: string, unit: string) => `${id}::${unit}`;
function parseKey(k: string): [string, string | null] {
  const i = k.indexOf('::');
  return i < 0 ? [k, null] : [k.slice(0, i), k.slice(i + 2)];
}
const isKg = (unit: string) => unit.trim().toLowerCase() === 'kg';
const qtyStep = (unit: string) => (isKg(unit) ? 0.5 : 1);
const minQty = (unit: string) => (isKg(unit) ? 0.5 : 1);
const roundQty = (unit: string, qty: number) => isKg(unit) ? Math.round(qty * 100) / 100 : Math.floor(qty);
const parseQty = (value: string) => Number(value.replace(',', '.'));
const formatQty = (qty: number) => qty.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

// Cành lá trang trí hai bên chữ thương hiệu (phong cách 21).
const Sprig = ({ flip }: { flip?: boolean }) => (
  <span className="sprig" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
    <svg width="26" height="40" viewBox="0 0 34 52" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M17 50 C15 38 15 24 17 8" />
      <path d="M17 40 C12 38 8 34 7 29 C12 30 15 34 17 40" />
      <path d="M17 40 C22 38 26 34 27 29 C22 30 19 34 17 40" />
      <path d="M17 28 C12 26 8 22 7 17 C12 18 15 22 17 28" />
      <path d="M17 28 C22 26 26 22 27 17 C22 18 19 22 17 28" />
      <path d="M17 16 C13 14 10 11 9 7 C13 8 16 11 17 16" />
      <path d="M17 16 C21 14 24 11 25 7 C21 8 18 11 17 16" />
    </svg>
  </span>
);

function PasswordField({ label, value, onChange, autoComplete }: { label: string; value: string; onChange: (value: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return <div className="field"><label>{label}</label><div className="password-field"><input type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Tối thiểu 8 ký tự" autoComplete={autoComplete} /><button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`} title={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>{show ? <path d="M4 4l16 16"/> : null}</svg></button></div></div>;
}

export default function Shop({ initialProducts }: { initialProducts: Product[] }) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [selUnit, setSelUnit] = useState<Record<string, string>>({});
  const [cardQty, setCardQty] = useState<Record<string, string>>({});
  const [cartPulse, setCartPulse] = useState(false);
  const [flyBadge, setFlyBadge] = useState<{ id: number; qty: number; x: number; y: number } | null>(null);
  const headerCartRef = useRef<HTMLButtonElement>(null);
  const bottomCartRef = useRef<HTMLButtonElement>(null);
  const [cart, setCart] = useState<Cart>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [profile, setProfile] = useState({ customerName: '', phone: '', address: '' });
  const [profileMsg, setProfileMsg] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authMode, setAuthMode] = useState<'in' | 'up'>('in');
  const [authUser, setAuthUser] = useState<{ id: string; email?: string } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [detail, setDetail] = useState<Product | null>(null);
  const [detailImg, setDetailImg] = useState(0);
  const [detailImgFailed, setDetailImgFailed] = useState(false);
  const [detailQty, setDetailQty] = useState('1');
  const [detailUnit, setDetailUnit] = useState('');
  const [form, setForm] = useState({ customerName: '', phone: '', address: '', deliveryDate: '', paymentMethod: 'COD' as 'COD' | 'Chuyển khoản' | 'SePay QR', note: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{
    id: string; total: number; databaseMsg: string;
    regularItems?: { name: string; qty: number; unit: string; total: number }[];
    fruitItems?: { name: string; qty: number; unit: string; total: number }[];
    regularSubtotal?: number; fruitEstimatedTotal?: number; shippingFee?: number; customerName?: string; phone?: string; address?: string; deliveryDate?: string; paymentMethod?: string;
    payment?: {
      paymentCode: string; amount: number; expiresAt: string | null; qrUrl: string | null;
      bankCode: string; accountNumber: string; accountHolder: string;
    } | null;
    paid?: boolean; expired?: boolean;
  } | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [savingQr, setSavingQr] = useState(false);
  const [qrSaveMsg, setQrSaveMsg] = useState('');
  const [zaloMsg, setZaloMsg] = useState('');
  const [shippingQuote, setShippingQuote] = useState<{
    address: string; matchedAddress: string; distanceKm: number; shippingFee: number;
  } | null>(null);
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState('');

  useEffect(() => {
    fetch('/api/products').then((r) => r.json()).then((d) => { setProducts(d.products || []); setLoading(false); })
      .catch(() => setLoading(false));
    try { setCart(JSON.parse(localStorage.getItem('ve-cart') || '{}')); } catch {}
    try {
      const savedProfile = JSON.parse(localStorage.getItem('goc-qua-profile:v1') || 'null');
      if (savedProfile) {
        const nextProfile = {
          customerName: String(savedProfile.customerName || ''),
          phone: String(savedProfile.phone || ''),
          address: String(savedProfile.address || ''),
        };
        setProfile(nextProfile);
        setForm((current) => ({ ...current, ...nextProfile }));
      }
    } catch {}
  }, []);
  useEffect(() => { localStorage.setItem('ve-cart', JSON.stringify(cart)); }, [cart]);
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    let alive = true;
    const loadUser = async () => {
      const { data } = await supabase.auth.getUser();
      if (!alive) return;
      setAuthUser(data.user ? { id: data.user.id, email: data.user.email } : null);
      if (data.user) {
        const { data: row } = await supabase.from('profiles').select('customer_name,phone,address').eq('id', data.user.id).maybeSingle();
        if (row && (row.customer_name || row.phone || row.address)) {
          const nextProfile = { customerName: row.customer_name || '', phone: row.phone || '', address: row.address || '' };
          setProfile(nextProfile);
          setForm((current) => ({ ...current, ...nextProfile }));
          localStorage.setItem('goc-qua-profile:v1', JSON.stringify(nextProfile));
        }
      }
    };
    loadUser();
    const { data: listener } = supabase.auth.onAuthStateChange(() => loadUser());
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);
  // Nhập địa chỉ là tính ship ngay: miễn phí 5km đầu, ngoài 5km 5.000đ/km vượt.
  useEffect(() => {
    const address = form.address.trim();
    if (!checkoutOpen || address.length < 8) {
      setShippingQuote(null); setShippingLoading(false); setShippingError('');
      return;
    }
    setShippingLoading(true); setShippingError('');
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/shipping-quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address }),
          signal: controller.signal,
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.quote) throw new Error(d.error || 'Chưa tính được phí ship.');
        setShippingQuote(d.quote);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setShippingQuote(null);
          setShippingError((err as Error).message);
        }
      } finally {
        if (!controller.signal.aborted) setShippingLoading(false);
      }
    }, 800);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [checkoutOpen, form.address]);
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
  useEffect(() => { const locked = !!(detail || cartOpen || checkoutOpen || success); document.body.style.overflow = locked ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [detail, cartOpen, checkoutOpen, success]);
  // Đơn SePay QR: đếm ngược hạn thanh toán + hỏi server mỗi 5 giây xem tiền về chưa.
  useEffect(() => {
    if (!success?.payment || success.paid) return;
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    const check = async () => {
      try {
        const r = await fetch(`/api/payment-status?orderId=${encodeURIComponent(success.id)}&code=${encodeURIComponent(success.payment!.paymentCode)}`);
        const d = await r.json().catch(() => ({}));
        if (d?.ok) setSuccess((s) => (s ? { ...s, paid: d.paid === true, expired: d.expired === true } : s));
      } catch { /* mạng chập chờn: lần poll sau thử lại */ }
    };
    const poll = window.setInterval(check, 5000);
    check();
    return () => { window.clearInterval(tick); window.clearInterval(poll); };
  }, [success?.id, success?.payment?.paymentCode, success?.paid]);

  const filtered = products.filter((p) =>
    q.trim() === '' || (p.name + p.origin + p.desc).toLowerCase().includes(q.toLowerCase()));

  // Bán theo quả tách riêng khỏi giá/quả: có giá = cố định, không tách đơn;
  // chưa có giá = shop cân/xác nhận và tách phần đó.
  const canSellByFruit = (p: Product) => Boolean(p.sellByFruit || p.pricePerFruit);
  const unitPrice = (p: Product, unit: string) => (unit === 'quả' ? (p.pricePerFruit || 0) : p.price);

  const cartItems = Object.entries(cart).map(([key, qty]) => {
    const [id, unit] = parseKey(key);
    const p = products.find((x) => x.id === id);
    if (!p) return null;
    const u = unit || p.unit;
    return { p, qty, unit: u, price: unitPrice(p, u), key };
  }).filter((x): x is NonNullable<typeof x> => !!x);
  const fruitCartItems = cartItems.filter((x) => x.unit === 'quả' && !x.p.pricePerFruit);
  const regularCartItems = cartItems.filter((x) => !fruitCartItems.includes(x));
  const regularSubtotal = regularCartItems.reduce((s, x) => s + x.price * x.qty, 0);
  const fruitEstimatedTotal = fruitCartItems.reduce((s, x) => s + x.price * x.qty, 0);
  const hasFruitItems = fruitCartItems.length > 0;
  const subtotal = cartItems.reduce((s, x) => s + x.price * x.qty, 0);
  const quoteForAddress = shippingQuote && shippingQuote.address === form.address.trim() ? shippingQuote : null;
  const ship = quoteForAddress?.shippingFee ?? null;
  const cartCount = cartItems.reduce((s, x) => s + x.qty, 0);

  function add(id: string, unit: string, qty = 1) {
    const k = cartKey(id, unit);
    setCart((c) => ({ ...c, [k]: roundQty(unit, (c[k] || 0) + qty) }));
  }
  function setQty(key: string, qty: number) {
    const [, unit] = parseKey(key);
    setCart((c) => { const n = { ...c }; if (!Number.isFinite(qty) || qty <= 0) delete n[key]; else n[key] = roundQty(unit || '', qty); return n; });
  }
  const chosenUnit = (p: Product) => selUnit[p.id] || p.unit;
  async function saveProfile() {
    const nextProfile = {
      customerName: profile.customerName.trim(),
      phone: profile.phone.trim(),
      address: profile.address.trim(),
    };
    if (!nextProfile.customerName || !/^0\d{8,9}$/.test(nextProfile.phone) || !nextProfile.address) {
      setProfileMsg('Bạn nhập đủ tên, số điện thoại 10 số bắt đầu bằng 0 và địa chỉ giao hàng nhé.');
      return;
    }
    localStorage.setItem('goc-qua-profile:v1', JSON.stringify(nextProfile));
    setProfile(nextProfile);
    setForm((current) => ({ ...current, ...nextProfile }));
    const supabase = createSupabaseBrowserClient();
    if (supabase && authUser) {
      const { error } = await supabase.from('profiles').upsert({
        id: authUser.id, email: authUser.email || null,
        customer_name: nextProfile.customerName, phone: nextProfile.phone, address: nextProfile.address,
        updated_at: new Date().toISOString(),
      });
      setProfileMsg(error ? 'Chưa lưu được hồ sơ. Bạn thử lại sau nhé.' : 'Đã lưu hồ sơ.');
    } else {
      setProfileMsg('Đã lưu hồ sơ.');
    }
  }
  async function signInOrUp(mode: 'in' | 'up') {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setProfileMsg('Tính năng tài khoản đang tạm ngưng. Bạn vẫn đặt hàng bình thường nhé.'); return; }
    if (!authEmail.trim() || authPassword.length < 8) { setProfileMsg('Bạn nhập email và mật khẩu tối thiểu 8 ký tự nhé.'); return; }
    if (mode === 'up' && authPassword !== authConfirmPassword) { setProfileMsg('Mật khẩu nhập lại chưa khớp. Bạn kiểm tra lại nhé.'); return; }
    const nextProfile = { customerName: profile.customerName.trim(), phone: profile.phone.trim(), address: profile.address.trim() };
    if (mode === 'up' && (!nextProfile.customerName || !/^0\d{8,9}$/.test(nextProfile.phone) || !nextProfile.address)) { setProfileMsg('Bạn nhập đủ tên người nhận, số điện thoại 10 số bắt đầu bằng 0 và địa chỉ giao hàng nhé.'); return; }
    setAuthBusy(true);
    try {
      const result = mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword })
        : await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword, options: { emailRedirectTo: `${window.location.origin}/`, data: nextProfile } });
      if (result.error) throw result.error;
      setAuthPassword(''); setAuthConfirmPassword('');
      const alreadyRegistered = mode === 'up' && result.data.user && Array.isArray(result.data.user.identities) && result.data.user.identities.length === 0;
      setProfileMsg(alreadyRegistered
        ? 'Email này đã có tài khoản nên hệ thống không gửi email tạo mới. Bạn đăng nhập, hoặc bấm “Gửi lại email xác nhận” nếu chưa xác nhận.'
        : mode === 'up' && !result.data.session
          ? 'Đã gửi email xác nhận tới hộp thư của bạn. Bạn kiểm tra cả mục Spam/Quảng cáo, bấm liên kết xác nhận rồi quay lại đăng nhập nhé.'
          : mode === 'up'
            ? 'Tạo tài khoản và đăng nhập thành công.'
            : 'Đăng nhập thành công.');
      if (mode === 'up' && !alreadyRegistered) {
        localStorage.setItem('goc-qua-profile:v1', JSON.stringify(nextProfile));
        setProfile(nextProfile);
        setForm((current) => ({ ...current, ...nextProfile }));
      }
      if (result.data.user && result.data.session && nextProfile.customerName && nextProfile.phone && nextProfile.address) {
        await supabase.from('profiles').upsert({ id: result.data.user.id, email: result.data.user.email || authEmail.trim(), customer_name: nextProfile.customerName, phone: nextProfile.phone, address: nextProfile.address, updated_at: new Date().toISOString() });
      }
    } catch (e) { setProfileMsg((e as Error).message); }
    finally { setAuthBusy(false); }
  }
  async function resendConfirmation() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setProfileMsg('Tính năng tài khoản đang tạm ngưng. Bạn vẫn đặt hàng bình thường nhé.'); return; }
    if (!authEmail.trim()) { setProfileMsg('Bạn nhập email cần gửi lại xác nhận nhé.'); return; }
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: authEmail.trim(), options: { emailRedirectTo: `${window.location.origin}/` } });
      if (error) throw error;
      setProfileMsg('Đã yêu cầu gửi lại email xác nhận. Bạn kiểm tra hộp thư đến và mục Spam/Quảng cáo nhé.');
    } catch (e) { setProfileMsg(`Chưa gửi lại được email xác nhận: ${(e as Error).message}`); }
    finally { setAuthBusy(false); }
  }
  async function signOut() {
    const supabase = createSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    setAuthUser(null);
    setProfileMsg('Đã đăng xuất.');
  }
  const maxQtyFor = (p: Product, unit: string) => (unit === 'quả' ? 99 : Math.max(minQty(unit), p.stock));
  const qtyFor = (p: Product, unit: string) => {
    const parsed = parseQty(cardQty[cartKey(p.id, unit)] ?? '1');
    return Math.min(maxQtyFor(p, unit), Math.max(minQty(unit), Number.isFinite(parsed) ? roundQty(unit, parsed) : 1));
  };
  function setCardQuantity(p: Product, unit: string, qty: number) {
    const safe = Number.isFinite(qty) ? roundQty(unit, qty) : minQty(unit);
    setCardQty((current) => ({ ...current, [cartKey(p.id, unit)]: String(Math.min(maxQtyFor(p, unit), Math.max(minQty(unit), safe))) }));
  }
  function setCardQuantityText(p: Product, unit: string, value: string) {
    if (!/^[0-9]*([.,][0-9]{0,2})?$/.test(value)) return;
    setCardQty((current) => ({ ...current, [cartKey(p.id, unit)]: value }));
  }
  function flyToCart(p: Product, qty: number, source?: HTMLElement | null) {
    const targets = [bottomCartRef.current, headerCartRef.current].filter(Boolean) as HTMLButtonElement[];
    const target = targets.find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && getComputedStyle(el).display !== 'none';
    });
    const finish = () => {
      if (!target) return;
      const rect = target.getBoundingClientRect();
      setFlyBadge({ id: Date.now(), qty, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      setCartPulse(true);
      window.setTimeout(() => setCartPulse(false), 520);
      window.setTimeout(() => setFlyBadge(null), 950);
    };
    if (!source || !target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    const sourceRect = source.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const img = source.querySelector('img');
    const clone = document.createElement('div');
    clone.className = 'fly-to-cart';
    clone.setAttribute('aria-hidden', 'true');
    if (img?.currentSrc || img?.src) {
      const flyImg = document.createElement('img');
      flyImg.src = img.currentSrc || img.src;
      flyImg.alt = '';
      clone.appendChild(flyImg);
    } else {
      clone.textContent = p.emoji || '🍎';
    }
    const size = Math.min(92, Math.max(58, sourceRect.width * 0.42));
    clone.style.left = `${sourceRect.left + sourceRect.width / 2 - size / 2}px`;
    clone.style.top = `${sourceRect.top + Math.min(sourceRect.height / 2, 110) - size / 2}px`;
    clone.style.width = `${size}px`;
    clone.style.height = `${size}px`;
    document.body.appendChild(clone);
    const dx = targetRect.left + targetRect.width / 2 - (sourceRect.left + sourceRect.width / 2);
    const dy = targetRect.top + targetRect.height / 2 - (sourceRect.top + Math.min(sourceRect.height / 2, 110));
    const animation = clone.animate([
      { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1, borderRadius: '22px' },
      { transform: `translate(${dx * 0.48}px, ${dy * 0.42 - 92}px) scale(.62) rotate(-5deg)`, opacity: .96, borderRadius: '26px', offset: .55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(8deg)`, opacity: .25, borderRadius: '999px' },
    ], { duration: 720, easing: 'cubic-bezier(.22,.75,.25,1)' });
    animation.onfinish = () => { clone.remove(); finish(); };
    animation.oncancel = () => clone.remove();
  }
  function addFromCard(p: Product, event: React.MouseEvent<HTMLButtonElement>) {
    const unit = chosenUnit(p);
    const qty = qtyFor(p, unit);
    add(p.id, unit, qty);
    flyToCart(p, qty, event.currentTarget.closest('.card') as HTMLElement | null);
  }
  async function saveQrImage() {
    if (!success?.payment?.qrUrl || savingQr) return;
    setSavingQr(true); setQrSaveMsg('');
    const filename = `goc-qua-qr-${success.payment.paymentCode}.png`;
    const downloadUrl = `/api/payment-qr?orderId=${encodeURIComponent(success.id)}&code=${encodeURIComponent(success.payment.paymentCode)}`;
    try {
      const res = await fetch(downloadUrl);
      if (!res.ok) throw new Error('Không tải được ảnh QR.');
      const blob = await res.blob();
      const file = new File([blob], filename, { type: blob.type || 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
        share?: (data: { files: File[]; title: string; text: string }) => Promise<void>;
      };
      const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isIOS && nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({
          files: [file],
          title: 'QR thanh toán Góc Quả',
          text: `QR thanh toán ${formatVND(success.payment.amount)} — nội dung ${success.payment.paymentCode}`,
        });
        setQrSaveMsg('Đã mở tùy chọn lưu ảnh QR.');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setQrSaveMsg('Đã tải ảnh QR xuống máy.');
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setQrSaveMsg('');
      } else {
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');
        setQrSaveMsg('Ảnh QR đã mở ở tab mới — nhấn giữ ảnh để lưu vào điện thoại.');
      }
    } finally {
      setSavingQr(false);
    }
  }
  function openDetail(p: Product) { setDetail(p); setDetailQty('1'); setDetailImg(0); setDetailImgFailed(false); setDetailUnit(chosenUnit(p)); }
  async function submitOrder(e: React.FormEvent) {
    e.preventDefault(); setError(''); setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const accessToken = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;
      const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify({ ...form, paymentMethod: hasFruitItems && form.paymentMethod === 'SePay QR' ? 'COD' : form.paymentMethod, items: cartItems.map((x) => ({ id: x.p.id, qty: x.qty, unit: x.unit })) }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Đặt hàng thất bại.');
      setSuccess({
        id: d.order.id, total: d.order.total, databaseMsg: d.database?.message || '', payment: d.payment || null, paid: false, expired: false,
        regularItems: (d.order.items || []).filter((x: any) => !(x.unit === 'quả' && !x.price)),
        fruitItems: (d.order.items || []).filter((x: any) => x.unit === 'quả' && !x.price),
        regularSubtotal: d.order.regularSubtotal, fruitEstimatedTotal: d.order.fruitEstimatedTotal,
        shippingFee: d.order.shippingFee, customerName: d.order.customerName, phone: d.order.phone,
        address: d.order.address, deliveryDate: d.order.deliveryDate, paymentMethod: d.order.paymentMethod,
      });
      const nextProfile = { customerName: form.customerName.trim(), phone: form.phone.trim(), address: form.address.trim() };
      localStorage.setItem('goc-qua-profile:v1', JSON.stringify(nextProfile));
      setProfile(nextProfile);
      setQrSaveMsg(''); setZaloMsg('');
      setNowMs(Date.now());
      setCart({}); setCheckoutOpen(false); setCartOpen(false);
    } catch (err) { setError((err as Error).message); } finally { setSubmitting(false); }
  }
  function buildZaloMessage() {
    if (!success?.fruitItems?.length) return '';
    const lines = [
      `Chào Góc Quả, mình vừa đặt đơn ${success.id} trên web.`,
      success.customerName ? `Tên: ${success.customerName}` : '',
      success.phone ? `SĐT: ${success.phone}` : '',
      success.address ? `Địa chỉ giao: ${success.address}` : '',
      success.deliveryDate ? `Ngày giao mong muốn: ${success.deliveryDate}` : '',
      '',
      'Phần theo quả cần shop cân và xác nhận tiền cuối:',
      ...success.fruitItems.map((i) => `- ${i.name} × ${formatQty(i.qty)} quả`),
    ];
    if (success.regularItems?.length) {
      lines.push('', 'Phần giá đã chốt:', ...success.regularItems.map((i) => `- ${i.name} × ${formatQty(i.qty)} ${i.unit}: ${formatVND(i.total)}`));
    }
    lines.push(
      '',
      `Phần đã chốt + ship hiện tại: ${formatVND(success.total)}`,
      'Shop cân phần theo quả rồi xác nhận giúp mình tổng tiền cuối trước khi giao nhé. Cảm ơn shop!',
    );
    return lines.filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '').join('\n');
  }
  async function copyZaloMessage(openZalo = false) {
    const text = buildZaloMessage();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setZaloMsg(openZalo ? 'Đã sao chép tin nhắn. Zalo đang mở — bạn dán tin nhắn vào ô chat rồi gửi nhé.' : 'Đã sao chép tin nhắn. Bạn mở Zalo, dán vào ô chat rồi gửi cho shop nhé.');
    } catch {
      setZaloMsg('Chưa sao chép tự động được. Bạn bấm giữ/chọn toàn bộ tin nhắn phía trên để sao chép, rồi dán sang Zalo nhé.');
    }
    if (openZalo) window.open(SHOP_INFO.zaloHref, '_blank', 'noopener,noreferrer');
  }
  const today = new Date().toISOString().slice(0, 10);
  const detailMaxQty = detail ? (detailUnit === 'quả' ? 99 : Math.max(minQty(detailUnit), detail.stock)) : 1;
  const detailQtyNumber = Math.min(detailMaxQty, Math.max(minQty(detailUnit || 'kg'), Number.isFinite(parseQty(detailQty)) ? roundQty(detailUnit || 'kg', parseQty(detailQty)) : 1));

  return (
    <div>
      <header className="brand-head"><div className="container brand-head-in">
        <div className="wordmark-row">
          <Sprig />
          <a className="wordmark serif" href="/">Góc Quả</a>
          <Sprig flip />
        </div>
        <button type="button" className="icon-btn brand-account" onClick={() => setAccountOpen(true)} aria-label="Mở tài khoản của bạn"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1.2-3.2 3.8-5 7-5s5.8 1.8 7 5" /></svg></button>
        <button ref={headerCartRef} type="button" className={`icon-btn brand-cart${cartPulse ? ' cart-pulse' : ''}`} onClick={() => setCartOpen(true)} aria-label="Mở giỏ hàng"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4h2l2.4 12.2A2 2 0 0 0 9.4 18h7.9a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="21" r="1.4" /><circle cx="18" cy="21" r="1.4" /></svg>{cartCount > 0 && <span className="cart-count">{formatQty(cartCount)}</span>}</button>
      </div></header>

      <main className="container">
        <h1 className="sr-only">Trái cây tươi theo mùa</h1>
        <div className="search-pill">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm xoài, cam, dưa hấu…" aria-label="Tìm trái cây" />
        </div>
        <aside className="note" aria-label="Lời cảm ơn"><p>Cảm ơn khách quen —<br />cảm ơn bạn đã ủng hộ vườn nhà em!</p></aside>
        <p className="tagline">Nhà vườn gia đình • Trái cây tươi mỗi ngày • Giao theo ngày bạn chọn</p>
        {loading ? <p>Đang tải trái cây…</p> : filtered.length === 0 ? <p>Không tìm thấy mặt hàng nào khớp. Thử từ khóa khác nhé.</p> : (
          <div className="grid" id="san-pham">{filtered.map((p) => {
            const sel = chosenUnit(p);
            const qty = qtyFor(p, sel);
            const inCartQty = cart[cartKey(p.id, sel)] || 0;
            const lineTotal = unitPrice(p, sel) * qty;
            const img = p.images?.[0] || p.image;
            return (
            <article className="card" key={p.id}>
              <button type="button" className="card-img" onClick={() => { if (p.stock !== 0) openDetail(p); }} disabled={p.stock === 0} aria-label={`Xem chi tiết ${p.name}`}>
                {img ? <img src={optimizeUrl(img, 600)} alt={p.name} loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  : <span className="img-ph"><span>{p.name}</span></span>}
              </button>
              <div className="card-body">
                <h3>{p.name}</h3>
                <div className="price-row"><span className="price serif">{sel === 'quả' && !p.pricePerFruit ? 'Cân & xác nhận' : formatVND(unitPrice(p, sel))}</span></div>
                {sel === 'quả' && p.pricePerFruit ? <div className="meta">Giá cố định/quả</div> : sel === 'quả' ? <div className="meta">Shop cân và xác nhận tiền trước khi giao</div> : null}
                <div className="unit-pills" role="group" aria-label={`Chọn đơn vị cho ${p.name}`}>
                  <button type="button" className={sel === p.unit ? 'pill-unit active' : 'pill-unit'} aria-pressed={sel === p.unit} onClick={() => setSelUnit((s) => ({ ...s, [p.id]: p.unit }))}>{p.unit}</button>
                  <button type="button" className={sel === 'quả' ? 'pill-unit active' : 'pill-unit'} aria-pressed={sel === 'quả'} disabled={!canSellByFruit(p)} title={canSellByFruit(p) ? 'Mua theo quả' : 'Mặt hàng này chưa bán theo quả'} onClick={() => setSelUnit((s) => ({ ...s, [p.id]: 'quả' }))}>quả</button>
                </div>
                <div className="card-qty" aria-label={`Số lượng ${p.name}`}>
                  <button type="button" onClick={() => setCardQuantity(p, sel, qty - qtyStep(sel))} disabled={p.stock === 0 || qty <= minQty(sel)} aria-label={`Giảm số lượng ${p.name}`}>−</button>
                  <label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={cardQty[cartKey(p.id, sel)] ?? '1'}
                      disabled={p.stock === 0}
                      aria-label={`Nhập số lượng ${p.name} theo ${sel}${isKg(sel) ? ', có thể nhập lẻ như 2,5' : ''}`}
                      placeholder={isKg(sel) ? 'VD: 2,5' : undefined}
                      onChange={(e) => setCardQuantityText(p, sel, e.target.value)}
                      onBlur={() => setCardQuantity(p, sel, qty)}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <span>{sel}</span>
                  </label>
                  <button type="button" onClick={() => setCardQuantity(p, sel, qty + qtyStep(sel))} disabled={p.stock === 0 || qty >= maxQtyFor(p, sel)} aria-label={`Tăng số lượng ${p.name}`}>＋</button>
                </div>
                <div className="card-total" aria-live="polite">
                  {p.stock === 0 ? 'Hết hàng' : sel === 'quả' && !p.pricePerFruit ? `Thêm ${formatQty(qty)} quả · shop cân & xác nhận` : `Tổng ${formatVND(lineTotal)}`}
                  {inCartQty > 0 ? <span> · Đã có {formatQty(inCartQty)} {sel} trong giỏ</span> : null}
                </div>
                <button type="button" className="btn card-add" onClick={(e) => addFromCard(p, e)} disabled={p.stock === 0}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 12.2A2 2 0 0 0 9.4 18h7.9a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="21" r="1.4" /><circle cx="18" cy="21" r="1.4" /></svg> {p.stock === 0 ? 'Hết hàng' : `Thêm ${formatQty(qty)} ${sel} vào giỏ`}</button>
              </div>
            </article>
            );
          })}</div>
        )}
      </main>

      <footer className="footer"><div className="container footer-grid">
        <section className="footer-brand">
          <b className="serif">Góc Quả</b>
          <p>Nhà vườn gia đình — 30 năm chọn quả kỹ bằng kinh nghiệm, trái cây tươi mỗi ngày, giao theo ngày bạn chọn.</p>
          <div className="footer-actions">
            <a className="footer-call" href={SHOP_INFO.phoneHref}>Gọi {SHOP_INFO.phoneDisplay}</a>
            <a className="footer-zalo" href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">Nhắn Zalo</a>
          </div>
        </section>
        <section className="footer-block">
          <h2>Ghé shop</h2>
          <p><span>Địa chỉ</span><b>{SHOP_INFO.address}</b></p>
          <p><span>Giờ mở cửa</span><b>{SHOP_INFO.openingHours}</b></p>
          <p><span>Giao hàng</span>{SHOP_INFO.shippingPolicy}</p>
        </section>
        <section className="footer-block">
          <h2>Chính sách</h2>
          <nav className="footer-policy" aria-label="Chính sách Góc Quả">
            <a href="/chinh-sach#thong-tin-chu-shop">Thông tin chủ shop</a>
            <a href="/chinh-sach#bao-mat">Bảo mật thông tin</a>
            <a href="/chinh-sach#gia">Chính sách giá</a>
            <a href="/chinh-sach#thanh-toan">Thanh toán & hoàn tiền</a>
            <a href="/chinh-sach#giao-hang">Giao hàng</a>
            <a href="/chinh-sach#doi-tra">Đổi trả</a>
            <a href="/chinh-sach#khieu-nai">Khiếu nại</a>
          </nav>
          <p className="footer-note">{SHOP_INFO.returnPolicy}</p>
        </section>
        <section className="footer-map">
          <div className="footer-map-head"><h2>Bản đồ</h2><a href={`https://www.google.com/maps/dir/?api=1&destination=${SHOP_INFO.latitude},${SHOP_INFO.longitude}`} target="_blank" rel="noreferrer">Chỉ đường ↗</a></div>
          <iframe title="Bản đồ Góc Quả — 61 Vân Hồ 3, Hai Bà Trưng, Hà Nội" src={`https://www.google.com/maps?q=${SHOP_INFO.latitude},${SHOP_INFO.longitude}&z=17&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
          <a className="footer-directions" href={`https://www.google.com/maps/dir/?api=1&destination=${SHOP_INFO.latitude},${SHOP_INFO.longitude}`} target="_blank" rel="noreferrer">Mở chỉ đường tới Góc Quả</a>
        </section>
      </div></footer>

      <nav className="bottomnav" aria-label="Điều hướng chính">
        <a href="/" className="active" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" /></svg><span>Trang chủ</span></a>
        <button ref={bottomCartRef} type="button" className={cartPulse ? 'cart-pulse' : undefined} onClick={() => setCartOpen(true)} aria-label="Mở giỏ hàng"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="12" height="17" rx="2" /><path d="M9 4.5a3 3 0 0 1 6 0" /><path d="M9 11h6M9 15h4" /></svg><span>Đơn hàng</span>{cartCount > 0 && <span className="cart-count">{formatQty(cartCount)}</span>}</button>
        <button type="button" onClick={() => setAccountOpen(true)} aria-label="Mở tài khoản của bạn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1.2-3.2 3.8-5 7-5s5.8 1.8 7 5" /></svg><span>Tài khoản</span></button>
      </nav>

      {flyBadge ? <div key={flyBadge.id} className="cart-fly-badge" style={{ left: flyBadge.x, top: flyBadge.y }} aria-hidden="true">+{formatQty(flyBadge.qty)}</div> : null}
      <span className="sr-only" role="status" aria-live="polite">{cartCount > 0 ? `Giỏ hàng có ${formatQty(cartCount)} sản phẩm` : ''}</span>

      {detail && (
        <div className="modal" role="dialog" aria-label={detail.name}><div className="overlay" onClick={() => setDetail(null)} />
          <div className="modal-card">
            <button className="btn btn-ghost btn-sm" style={{ float: 'right' }} onClick={() => setDetail(null)}>Đóng</button>
            {(() => { const dImgs = (detail.images?.length ? detail.images : detail.image ? [detail.image] : []); return dImgs.length ? (<div>
              {dImgs.length > 0 && !detailImgFailed ? <img className="modal-img" src={optimizeUrl(dImgs[Math.min(detailImg, dImgs.length - 1)], 800)} alt={detail.name} onError={() => setDetailImgFailed(true)} /> : <div className="img-ph big"><span className="ph-emoji" role="img" aria-label={detail.name}>{detail.emoji || '🍎'}</span></div>}
              {dImgs.length > 1 && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>{dImgs.map((u, i) => (
                <button key={i} type="button" onClick={() => setDetailImg(i)} aria-label={`Xem ảnh ${i + 1} của ${detail.name}`} aria-pressed={i === detailImg} style={{ width: 64, height: 64, padding: 0, borderRadius: 10, overflow: 'hidden', cursor: 'pointer', border: i === detailImg ? '2px solid var(--gold)' : '2px solid transparent', opacity: i === detailImg ? 1 : 0.7 }}><img src={optimizeUrl(u, 200)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></button>
              ))}</div>}
            </div>) : (<div className="img-ph big"><span className="ph-emoji" role="img" aria-label={detail.name}>{detail.emoji || '🍎'}</span></div>); })()}
            <h2 className="serif" style={{ margin: '10px 0 4px' }}>{detail.name}</h2>
            {detail.tag && <div><span className="badge" style={{ position: 'static', display: 'inline-block', marginBottom: 8 }}>{detail.tag}</span></div>}
            <p className="meta">{detail.origin} · Mùa {detail.season} · ★ {detail.rating} · Còn {detail.stock} {detail.unit}</p>
            <p>{detail.desc}</p>
            <p className="price">{detailUnit === 'quả' && !detail.pricePerFruit ? 'Cân & xác nhận' : <>{formatVND(unitPrice(detail, detailUnit))} <span className="per">/{detailUnit}</span></>} {detail.oldPrice && detailUnit === detail.unit ? <span className="old">{formatVND(detail.oldPrice)}</span> : null}</p>
            <div className="unit-pills" role="group" aria-label={`Chọn đơn vị cho ${detail.name}`}>
              <button type="button" className={detailUnit === detail.unit ? 'pill-unit active' : 'pill-unit'} aria-pressed={detailUnit === detail.unit} onClick={() => { setDetailUnit(detail.unit); setDetailQty('1'); }}>{detail.unit}</button>
              <button type="button" className={detailUnit === 'quả' ? 'pill-unit active' : 'pill-unit'} aria-pressed={detailUnit === 'quả'} disabled={!canSellByFruit(detail)} title={canSellByFruit(detail) ? 'Mua theo quả' : 'Mặt hàng này chưa bán theo quả'} onClick={() => { setDetailUnit('quả'); setDetailQty('1'); }}>quả</button>
            </div>
            {detailUnit === 'quả' && !detail.pricePerFruit ? (
              <div className="fruit-confirm-note">
                <b>Mặt hàng này bán theo quả nhưng chưa có giá cố định.</b><br />
                Shop sẽ cân quả thật và gọi/Zalo xác nhận tiền cuối trước khi giao. Cần hỏi nhanh, bạn gọi <a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a> hoặc <a href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">nhắn Zalo</a>.
              </div>
            ) : detailUnit === 'quả' && detail.pricePerFruit ? <p className="meta">Giá cố định theo quả — đơn không tách phần này.</p> : null}
            <div className="qty"><button type="button" onClick={() => setDetailQty(String(Math.max(minQty(detailUnit), roundQty(detailUnit, detailQtyNumber - qtyStep(detailUnit)))))}>−</button><label className="qty-input"><input type="text" inputMode="decimal" value={detailQty} aria-label={`Nhập số lượng ${detail.name} theo ${detailUnit}`} onChange={(e) => { if (/^[0-9]*([.,][0-9]{0,2})?$/.test(e.target.value)) setDetailQty(e.target.value); }} onBlur={() => setDetailQty(String(detailQtyNumber))} onFocus={(e) => e.currentTarget.select()} /><span>{detailUnit}</span></label><button type="button" onClick={() => setDetailQty(String(Math.min(detailMaxQty, roundQty(detailUnit, detailQtyNumber + qtyStep(detailUnit)))))}>＋</button>
              <span style={{ marginLeft: 'auto', fontWeight: 800 }}>{detailUnit === 'quả' && !detail.pricePerFruit ? 'Chờ cân/xác nhận' : formatVND(unitPrice(detail, detailUnit) * detailQtyNumber)}</span></div>
            <button className="btn" style={{ width: '100%', marginTop: 16 }} onClick={(e) => { add(detail.id, detailUnit, detailQtyNumber); setDetail(null); window.setTimeout(() => flyToCart(detail, detailQtyNumber, e.currentTarget.closest('.modal-card') as HTMLElement | null), 30); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 12.2A2 2 0 0 0 9.4 18h7.9a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="21" r="1.4" /><circle cx="18" cy="21" r="1.4" /></svg> Thêm {formatQty(detailQtyNumber)} {detailUnit} vào giỏ</button>
          </div>
        </div>
      )}

      {accountOpen && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Tài khoản của bạn"><div className="overlay" onClick={() => setAccountOpen(false)} />
          <div className="modal-card account-card">
            <button className="btn btn-ghost btn-sm" style={{ float: 'right' }} onClick={() => setAccountOpen(false)}>Đóng</button>
            <h2 className="serif" style={{ marginTop: 0 }}>Tài khoản của bạn</h2>
            <p className="meta">{authUser ? `Đã đăng nhập ${authUser.email || ''}.` : supabaseConfigured() ? 'Đăng nhập hoặc tạo tài khoản để đặt hàng nhanh hơn.' : 'Tính năng tài khoản đang tạm ngưng.'}</p>
            {!authUser && supabaseConfigured() ? <>
              <div className="auth-tabs" role="tablist" aria-label="Đăng nhập hoặc tạo tài khoản">
                <button type="button" role="tab" aria-selected={authMode === 'in'} className={authMode === 'in' ? 'active' : ''} onClick={() => { setAuthMode('in'); setProfileMsg(''); }}>Đăng nhập</button>
                <button type="button" role="tab" aria-selected={authMode === 'up'} className={authMode === 'up' ? 'active' : ''} onClick={() => { setAuthMode('up'); setProfileMsg(''); }}>Tạo tài khoản</button>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); signInOrUp(authMode); }}>
                <div className="field"><label>Email {authMode === 'up' ? 'đăng ký' : 'đăng nhập'}</label><input type="email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="ban@example.com" autoComplete="email" required /></div>
                <PasswordField label="Mật khẩu" value={authPassword} onChange={setAuthPassword} autoComplete={authMode === 'up' ? 'new-password' : 'current-password'} />
                {authMode === 'up' ? <PasswordField label="Nhập lại mật khẩu" value={authConfirmPassword} onChange={setAuthConfirmPassword} autoComplete="new-password" /> : null}
                {authMode === 'up' ? <>
                  <div className="field"><label>Tên người nhận *</label><input value={profile.customerName} onChange={(e) => setProfile({ ...profile, customerName: e.target.value })} placeholder="VD: Nguyễn Văn Anh" autoComplete="name" required /></div>
                  <div className="field"><label>Số điện thoại *</label><input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} placeholder="VD: 0912345678" inputMode="tel" autoComplete="tel" required /></div>
                  <div className="field"><label>Địa chỉ giao hàng *</label><textarea value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} placeholder="Số nhà, đường, phường, quận, Hà Nội…" autoComplete="street-address" rows={3} required /></div>
                </> : null}
                <button type="submit" className="btn" style={{ width: '100%', marginBottom: 10 }} disabled={authBusy}>{authBusy ? 'Đang xử lý…' : authMode === 'up' ? 'Tạo tài khoản và gửi email xác nhận' : 'Đăng nhập'}</button>
              </form>
              {authMode === 'up' ? <button type="button" className="btn btn-ghost" style={{ width: '100%', marginBottom: 14 }} disabled={authBusy} onClick={resendConfirmation}>Gửi lại email xác nhận</button> : null}
            </> : null}
            {authUser ? <>
              <div className="field"><label>Tên người nhận *</label><input value={profile.customerName} onChange={(e) => setProfile({ ...profile, customerName: e.target.value })} placeholder="VD: Nguyễn Văn Anh" autoComplete="name" /></div>
              <div className="field"><label>Số điện thoại *</label><input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} placeholder="VD: 0912345678" inputMode="tel" autoComplete="tel" /></div>
              <div className="field"><label>Địa chỉ giao hàng *</label><textarea value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} placeholder="Số nhà, đường, phường, quận, Hà Nội…" autoComplete="street-address" rows={3} /></div>
              <button type="button" className="btn" style={{ width: '100%', marginTop: 10 }} onClick={saveProfile}>Lưu hồ sơ</button>
              <button type="button" className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={signOut}>Đăng xuất</button>
            </> : null}
            {profileMsg ? <p className="meta" role="status" aria-live="polite" style={{ color: '#2e7d32', fontWeight: 700 }}>{profileMsg}</p> : null}
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="drawer"><div className="overlay" onClick={() => setCartOpen(false)} />
          <aside className="panel" aria-label="Giỏ hàng">
            <h2 className="serif">Giỏ hàng của bạn</h2>
            {cartItems.length === 0 ? <p>Giỏ đang trống. Chọn vài loại quả tươi nhé.</p> : <>
              {[
                { title: 'Phần giá đã chốt', items: regularCartItems, total: regularSubtotal, fruit: false },
                { title: 'Theo quả — shop cân & xác nhận lại', items: fruitCartItems, total: fruitEstimatedTotal, fruit: true },
              ].filter((group) => group.items.length > 0).map((group) => (
                <section key={group.title} className={group.fruit ? 'cart-group fruit' : 'cart-group'}>
                  <div className="cart-group-head"><b>{group.title}</b><b>{group.fruit ? 'Chờ cân/xác nhận' : formatVND(group.total)}</b></div>
                  {group.fruit && <p className="meta">Phần này chưa có giá cố định theo quả. Shop sẽ cân quả thật và gọi/Zalo xác nhận tiền cuối trước khi giao. Cần hỏi nhanh: <a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a> · <a href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">Nhắn Zalo</a>.</p>}
                  {group.items.map(({ p, qty, unit, price, key }) => {
                    const thumb = p.images?.[0] || p.image;
                    return (
                    <div className="line-item" key={key}>
                      {thumb ? <img className="thumb" src={optimizeUrl(thumb, 200)} alt={p.name} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                        : <span className="thumb-ph">{p.name.charAt(0)}</span>}
                      <div className="line-item-info"><b>{p.name}</b><br /><span className="meta">{unit === 'quả' && !price ? 'Chưa có giá cố định · shop cân/xác nhận' : `${formatVND(price)} /${unit}`}</span></div><button type="button" className="icon-remove" onClick={() => setQty(key, 0)} aria-label={`Xóa ${p.name} khỏi giỏ`} title="Xóa khỏi giỏ"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
                      <div className="qty cart-qty"><button type="button" onClick={() => setQty(key, qty - qtyStep(unit))} aria-label={`Giảm ${p.name}`}>−</button>{isKg(unit) ? <label className="qty-input"><input type="text" inputMode="decimal" defaultValue={formatQty(qty)} key={qty} aria-label={`Nhập số kg ${p.name}, có thể nhập lẻ như 2,5`} onBlur={(e) => { const next = parseQty(e.target.value); if (Number.isFinite(next) && next > 0) setQty(key, Math.min(p.stock, next)); else e.target.value = formatQty(qty); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onFocus={(e) => e.currentTarget.select()} /><span>{unit}</span></label> : <b>{formatQty(qty)} {unit}</b>}<button type="button" onClick={() => setQty(key, Math.min(unit === 'quả' ? 99 : p.stock, qty + qtyStep(unit)))} aria-label={`Tăng ${p.name}`}>＋</button></div>
                      <b className="line-item-total">{unit === 'quả' && !price ? 'Chờ xác nhận' : formatVND(price * qty)}</b>
                    </div>
                    );
                  })}
                </section>
              ))}
              <div className="total-row"><span>{hasFruitItems ? 'Phần giá đã chốt' : 'Tạm tính'}</span><b>{formatVND(subtotal)}</b></div>
              <div className="total-row"><span>Phí ship</span><b>Tính theo địa chỉ</b></div>
              <p className="meta">{SHOP_INFO.shippingPolicy} Nhập địa chỉ ở bước đặt hàng để xem phí ship và tổng tiền.</p>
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
            <p className="meta">Các mục * là bắt buộc — đơn hàng sẽ được ghi nhận ngay sau khi bạn gửi.</p>
            <div className="order-summary" aria-label="Tóm tắt đơn hàng">
              {regularCartItems.length > 0 && <>
                <div className="summary-group-title">Phần giá đã chốt</div>
                {regularCartItems.map(({ p, qty, unit, price, key }) => (
                  <div className="total-row" key={key}><span>{p.name} × {formatQty(qty)} {unit}</span><b>{formatVND(price * qty)}</b></div>
                ))}
                <div className="total-row"><span>Tiền hàng đã chốt</span><b>{formatVND(regularSubtotal)}</b></div>
              </>}
              {fruitCartItems.length > 0 && <>
                <div className="summary-group-title fruit">Theo quả — cần cân & xác nhận</div>
                {fruitCartItems.map(({ p, qty, unit, price, key }) => (
                  <div className="total-row" key={key}><span>{p.name} × {formatQty(qty)} {unit} · chưa có giá cố định</span><b>Chờ cân/xác nhận</b></div>
                ))}
                <div className="total-row"><span>Phần theo quả</span><b>Shop cân & xác nhận</b></div>
                <p className="fruit-confirm-note">Shop sẽ cân quả thật và gọi/Zalo xác nhận tiền cuối trước khi giao/thu phần theo quả. Cần liên hệ shop: <a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a> · <a href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">Nhắn Zalo</a>.</p>
              </>}
              <div className="total-row"><span>{hasFruitItems ? 'Tiền hàng đã chốt' : 'Tạm tính'}</span><b>{formatVND(subtotal)}</b></div>
              <div className="total-row"><span>Phí ship{quoteForAddress ? ` (${quoteForAddress.distanceKm.toLocaleString('vi-VN')}km)` : ''}</span><b>{shippingLoading ? 'Đang tính…' : ship === null ? 'Nhập địa chỉ để tính' : ship === 0 ? 'Miễn phí' : formatVND(ship)}</b></div>
              <div className="total-row big"><span>{hasFruitItems ? 'Đã chốt + ship' : 'Tổng cộng'}</span><span>{ship === null ? `${formatVND(subtotal)} + ship` : formatVND(subtotal + ship)}</span></div>
            </div>
            {error && <div className="err">{error}</div>}
            <form onSubmit={submitOrder}>
              <div className="field"><label>Tên người mua *</label><input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder="VD: Nguyễn Văn Anh" autoComplete="name" required /></div>
              <div className="field"><label>Số điện thoại *</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="VD: 0912345678" inputMode="tel" autoComplete="tel" required /></div>
              <div className="field"><label>Địa chỉ giao hàng *</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Số nhà, đường, phường, quận, Hà Nội…" autoComplete="street-address" required />
                <p className="meta" role="status" aria-live="polite" style={{ marginTop: 6 }}>
                  {shippingLoading
                    ? 'Đang tính khoảng cách và phí ship…'
                    : shippingError
                      ? shippingError
                      : quoteForAddress
                        ? `Khoảng cách ước tính ${quoteForAddress.distanceKm.toLocaleString('vi-VN')}km từ ${SHOP_INFO.address} — ${quoteForAddress.shippingFee === 0 ? 'miễn phí ship.' : `phí ship ${formatVND(quoteForAddress.shippingFee)}.`}`
                        : SHOP_INFO.shippingPolicy}
                </p>
              </div>
              <div className="field"><label>Ngày giao mong muốn *</label><input type="date" lang="vi" min={today} value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} required /></div>
              <div className="field"><label>Phương thức thanh toán *</label><select value={hasFruitItems && form.paymentMethod === 'SePay QR' ? 'COD' : form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as typeof form.paymentMethod })}><option>COD</option><option>Chuyển khoản</option><option disabled={hasFruitItems}>SePay QR{hasFruitItems ? ' — chưa dùng khi theo quả chưa có giá' : ''}</option></select>{hasFruitItems && <p className="meta" style={{ marginTop: 6 }}>Đơn có phần theo quả chưa có giá cố định nên chưa thanh toán QR ngay, vì shop cần cân và xác nhận tiền cuối trước. Bạn chọn COD hoặc chuyển khoản sau khi shop xác nhận.</p>}</div>
              <div className="field"><label>Ghi chú (không bắt buộc)</label><textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="VD: Giao buổi chiều, gọi trước 30 phút…" /></div>
              <p className="meta">Gồm {cartCount} món · Ship {ship === null ? 'tính theo địa chỉ' : ship === 0 ? 'miễn phí' : formatVND(ship)} · {form.paymentMethod === 'COD' ? 'Thanh toán khi nhận hàng' : 'Chuyển khoản trước khi giao — shop xác nhận sau khi nhận tiền'}</p>
              <p className="meta">Đổi trả: {SHOP_INFO.returnPolicy}<br />{SHOP_INFO.paymentSupport}</p>
              <label className="consent"><input type="checkbox" checked={policyAccepted} onChange={(e) => setPolicyAccepted(e.target.checked)} required /><span>Tôi đã xem giỏ hàng, tổng tiền và đồng ý với <a href="/chinh-sach" target="_blank" rel="noreferrer">chính sách giá, thanh toán, giao hàng, đổi trả và bảo mật</a> của Góc Quả.</span></label>
              <button className="btn" style={{ width: '100%' }} disabled={submitting || shippingLoading || !quoteForAddress || !policyAccepted}>{submitting ? 'Đang gửi đơn…' : shippingLoading ? 'Đang tính phí ship…' : !quoteForAddress ? 'Nhập địa chỉ để tính ship' : `Xác nhận đặt hàng — ${hasFruitItems ? 'đã chốt + ship ' : ''}${formatVND(subtotal + (ship || 0))}`}</button>
              <button type="button" className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={() => setCheckoutOpen(false)}>Quay lại giỏ</button>
            </form>
          </div>
        </div>
      )}

      {success && (
        <div className="modal"><div className="overlay" onClick={() => setSuccess(null)} />
          <div className="modal-card"><div className="ok-box">
            <div className="ok-mark">✓</div>
            <h2 className="serif">{success.payment && !success.paid ? 'Đơn đã tạo — quét QR để thanh toán' : 'Đặt hàng thành công!'}</h2>
            <p>Mã đơn của bạn: <b>{success.id}</b><br />{success.fruitItems?.length ? 'Phần đã chốt + ship' : 'Tổng tiền'}: <b>{formatVND(success.total)}</b><br />Shop sẽ gọi xác nhận trước khi giao.</p>
            {(success.regularItems?.length || success.fruitItems?.length) ? (
              <div className="order-summary" style={{ textAlign: 'left' }}>
                {success.regularItems?.length ? <>
                  <div className="summary-group-title">Phần giá đã chốt</div>
                  {success.regularItems.map((i, idx) => <div className="total-row" key={`sr-${idx}`}><span>{i.name} × {formatQty(i.qty)} {i.unit}</span><b>{formatVND(i.total)}</b></div>)}
                </> : null}
                {success.fruitItems?.length ? <>
                  <div className="summary-group-title fruit">Theo quả — cần cân & xác nhận</div>
                  {success.fruitItems.map((i, idx) => <div className="total-row" key={`sf-${idx}`}><span>{i.name} × {formatQty(i.qty)} {i.unit} · chưa có giá cố định</span><b>Chờ cân/xác nhận</b></div>)}
                  <p className="fruit-confirm-note">Shop sẽ cân quả thật và gọi/Zalo xác nhận tiền cuối trước khi giao/thu phần theo quả. Cần liên hệ ngay: <a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a> · <a href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">Nhắn Zalo</a>.</p>
                </> : null}
                {typeof success.shippingFee === 'number' ? <div className="total-row"><span>Phí ship</span><b>{success.shippingFee === 0 ? 'Miễn phí' : formatVND(success.shippingFee)}</b></div> : null}
              </div>
            ) : null}
            {success.fruitItems?.length ? (
              <div className="zalo-message-box">
                <h3 className="serif" style={{ margin: '0 0 8px' }}>Tin nhắn gửi Zalo cho shop</h3>
                <p className="meta">Đơn có phần theo quả chưa có giá cố định. Mình đã soạn sẵn tin nhắn để shop cân và xác nhận nhanh. Zalo không cho web tự điền sẵn chữ vào ô chat, nên bạn bấm nút dưới đây: web sao chép tin nhắn và mở Zalo, bạn chỉ cần dán rồi gửi.</p>
                <textarea readOnly rows={9} value={buildZaloMessage()} aria-label="Tin nhắn soạn sẵn gửi Zalo cho shop" />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  <button type="button" className="btn btn-sm" onClick={() => copyZaloMessage(true)}>Sao chép & mở Zalo</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyZaloMessage(false)}>Chỉ sao chép tin nhắn</button>
                  <a className="btn btn-ghost btn-sm" href={SHOP_INFO.phoneHref}>Gọi {SHOP_INFO.phoneDisplay}</a>
                </div>
                {zaloMsg ? <p className="meta" role="status" aria-live="polite" style={{ marginTop: 8, color: '#2e7d32', fontWeight: 700 }}>{zaloMsg}</p> : null}
              </div>
            ) : null}
            {success.payment ? (
              success.paid ? (
                <p style={{ color: '#2e7d32', fontWeight: 800 }}>Đã nhận thanh toán. Cảm ơn bạn!</p>
              ) : (
                <div>
                  {success.payment.qrUrl ? (
                    <img src={success.payment.qrUrl} alt={`QR thanh toán đơn ${success.id}`} style={{ width: 'min(300px, 100%)', height: 'auto', borderRadius: 16, border: '1px solid var(--line)' }} />
                  ) : null}
                  <p style={{ margin: '12px 0 4px' }}>
                    {success.payment.bankCode} · <b>{success.payment.accountNumber}</b>
                    {success.payment.accountHolder ? <><br />{success.payment.accountHolder}</> : null}
                    <br />Nội dung chuyển khoản: <b>{success.payment.paymentCode}</b>
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 }}>
                    {success.payment.qrUrl ? (
                      <button type="button" className="btn btn-sm" onClick={saveQrImage} disabled={savingQr}>
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>
                        {savingQr ? 'Đang lưu ảnh…' : 'Lưu ảnh QR'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => navigator.clipboard?.writeText(success.payment!.paymentCode).catch(() => {})}
                    >
                      Sao chép nội dung chuyển khoản
                    </button>
                  </div>
                  <p className="meta" style={{ marginTop: 8 }}>
                    Dùng điện thoại: bấm <b>Lưu ảnh QR</b>, rồi mở app ngân hàng và chọn quét QR từ ảnh đã lưu.
                  </p>
                  {qrSaveMsg ? <p className="meta" role="status" aria-live="polite" style={{ marginTop: 6, color: '#2e7d32', fontWeight: 700 }}>{qrSaveMsg}</p> : null}
                  <p className="meta" style={{ marginTop: 10 }}>
                    {success.expired
                      ? 'Mã QR đã hết hạn hiển thị. Nếu bạn đã chuyển khoản, shop vẫn đối soát theo mã trên; chưa chuyển thì liên hệ shop để tạo mã mới.'
                      : `Đang chờ thanh toán${success.payment.expiresAt ? ` — còn ${Math.max(0, Math.floor((Date.parse(success.payment.expiresAt) - nowMs) / 60000))}:${String(Math.max(0, Math.floor(((Date.parse(success.payment.expiresAt) - nowMs) % 60000) / 1000))).padStart(2, '0')}` : ''}. Giữ nguyên nội dung ${success.payment.paymentCode} để hệ thống tự xác nhận.`}
                  </p>
                </div>
              )
            ) : null}
            <p className="meta">{SHOP_INFO.paymentSupport}<br />Đổi trả: {SHOP_INFO.returnPolicy}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginBottom: 12 }}>
              <a className="btn btn-ghost btn-sm" href={SHOP_INFO.phoneHref}>Gọi {SHOP_INFO.phoneDisplay}</a>
              <a className="btn btn-ghost btn-sm" href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">Nhắn Zalo</a>
            </div>
            <button className="btn" onClick={() => setSuccess(null)}>Tiếp tục mua sắm</button>
          </div></div>
        </div>
      )}
    </div>
  );
}
