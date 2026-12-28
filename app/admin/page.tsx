'use client';
import { useEffect, useState } from 'react';
import type { Order, Product } from '@/lib/types';
import { formatVND } from '@/lib/types';
import { uploadImage } from '@/lib/cloudinary';
import AdminDashboard from '@/components/AdminDashboard';
import { createSupabaseBrowserClient, supabaseConfigured } from '@/lib/supabase/client';

const STATUSES = ['Mới', 'Đang chuẩn bị', 'Đang giao', 'Hoàn thành', 'Đã hủy'];

export default function Admin() {
  const [authed, setAuthed] = useState(false);
  const [pw, setPw] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [newOrderAlert, setNewOrderAlert] = useState('');
  const [pushMsg, setPushMsg] = useState('');
  const [tab, setTab] = useState<'dashboard' | 'orders' | 'products' | 'settings'>('dashboard');
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState('Tất cả');
  const [msg, setMsg] = useState('');
  const [productSource, setProductSource] = useState('local');
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [uploading, setUploading] = useState<number | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [fruitPriceDrafts, setFruitPriceDrafts] = useState<Record<string, string>>({});
  const [sellByFruitDrafts, setSellByFruitDrafts] = useState<Record<string, boolean>>({});
  const [savingFruitPrice, setSavingFruitPrice] = useState<string | null>(null);
  const editImgs = (editing?.images?.length ? editing.images : editing?.image ? [editing.image] : []).filter(Boolean);
  function setImg(i: number, url: string) {
    const arr = [...editImgs]; while (arr.length < 3) arr.push('');
    arr[i] = url.trim(); const imgs = arr.filter(Boolean);
    setEditing((e) => e ? { ...e, images: imgs, image: imgs[0] || '' } : e);
  }
  async function uploadImg(i: number, file: File | undefined) {
    if (!file) return;
    const cfg = settings?.cloudinary;
    if (!cfg?.configured) { setMsg('Chưa cấu hình Cloudinary — dán link ảnh vào ô bên dưới, hoặc điền NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME + NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET vào .env.local rồi chạy lại.'); return; }
    setUploading(i);
    try { const url = await uploadImage(file); setImg(i, url); setMsg('Đã tải ảnh lên Cloudinary.'); }
    catch (e) { setMsg('Upload thất bại: ' + (e as Error).message); }
    finally { setUploading(null); }
  }
  async function uploadMany(files: FileList | null) {
    if (!files?.length) return;
    const cfg = settings?.cloudinary;
    if (!cfg?.configured) { setMsg('Chưa cấu hình Cloudinary nên chưa tải ảnh tự động được.'); return; }
    const selected = Array.from(files).slice(0, 3);
    setUploading(0);
    try {
      const urls: string[] = [];
      for (let i = 0; i < selected.length; i++) {
        setUploading(i);
        urls.push(await uploadImage(selected[i]));
      }
      setEditing((e) => e ? { ...e, images: urls, image: urls[0] || '' } : e);
      setMsg(`Đã tải ${urls.length} ảnh lên Cloudinary. Bấm “Thêm vào Sheet” để lưu sản phẩm.`);
    } catch (e) {
      setMsg('Upload ảnh thất bại: ' + (e as Error).message);
    } finally {
      setUploading(null);
    }
  }
  function startAddProduct() {
    setMsg('');
    setEditing({
      name: '', price: 0, unit: 'kg', stock: 0,
      category: categories[0]?.name || 'Trái cây theo mùa',
      origin: '', season: 'Quanh năm', tag: '', emoji: '🍎',
      image: '', images: [], desc: '', rating: 5,
    });
  }

  useEffect(() => { fetch('/api/admin/login').then((r) => r.json()).then((d) => { if (d.authed) setAuthed(true); }).catch(() => {}); }, []);
  useEffect(() => { if (!authed) return; loadAll(); }, [authed]);
  useEffect(() => {
    if (!authed) return;
    let knownIds = new Set<string>();
    let first = true;
    const notify = (order: any) => {
      const text = `Đơn mới ${order.id || ''} · ${order.customer_name || order.customerName || 'Khách'} · ${formatVND(Number(order.total || 0))}`;
      setNewOrderAlert(text);
      setMsg(text);
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) { const ctx = new AudioCtx(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.frequency.value = 880; gain.gain.value = 0.08; osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.35); }
      } catch {}
      if ('Notification' in window && Notification.permission === 'granted') new Notification('Góc Quả có đơn mới', { body: text, icon: '/logo.svg', tag: `order-${order.id}` });
      loadAll();
    };
    const supabase = createSupabaseBrowserClient();
    let channel: any = null;
    if (supabase) {
      channel = supabase.channel('goc-qua-admin-orders')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, (payload) => notify(payload.new))
        .subscribe();
    }
    const poll = window.setInterval(async () => {
      try {
        const d = await fetch('/api/orders').then((r) => r.json());
        const list = d.orders || [];
        if (first) { knownIds = new Set(list.map((o: Order) => o.id)); first = false; return; }
        const fresh = list.filter((o: Order) => !knownIds.has(o.id));
        knownIds = new Set(list.map((o: Order) => o.id));
        if (fresh.length) notify(fresh[0]);
      } catch {}
    }, 15000);
    fetch('/api/orders').then((r) => r.json()).then((d) => { knownIds = new Set((d.orders || []).map((o: Order) => o.id)); first = false; }).catch(() => {});
    return () => { window.clearInterval(poll); if (supabase && channel) supabase.removeChannel(channel); };
  }, [authed]);

  async function loadAll() {
    const [o, p, s, c] = await Promise.all([
      fetch('/api/orders').then((r) => r.json()),
      fetch('/api/products').then((r) => r.json()),
      fetch('/api/settings').then((r) => r.json()),
      fetch('/api/categories').then((r) => r.json()),
    ]);
    if (o && o.ok === false) { setAuthed(false); setMsg('Phiên đăng nhập đã hết hạn, đăng nhập lại nhé.'); return; }
    setOrders(o.orders || []); setProducts(p.products || []); setProductSource(p.source || 'local'); setSettings(s); setCategories(c.categories || []);
  }
  async function login(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) });
    const d = await res.json().catch(() => ({}));
    if (res.ok) { setPw(''); setMsg(''); setAuthed(true); }
    else setMsg(d.error || 'Đăng nhập thất bại.');
  }
  async function loginSupabase(mode: 'in' | 'up') {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setMsg('Supabase chưa được cấu hình trên web.'); return; }
    if (!adminEmail.trim() || adminPassword.length < 8) { setMsg('Nhập email admin và mật khẩu tối thiểu 8 ký tự.'); return; }
    const result = mode === 'in'
      ? await supabase.auth.signInWithPassword({ email: adminEmail.trim(), password: adminPassword })
      : await supabase.auth.signUp({ email: adminEmail.trim(), password: adminPassword, options: { emailRedirectTo: `${window.location.origin}/admin` } });
    if (result.error) { setMsg(result.error.message); return; }
    setAdminPassword('');
    if (!result.data.session) { setMsg('Đã tạo tài khoản. Mở email xác nhận rồi đăng nhập lại; sau đó cần cấp quyền admin trong Supabase.'); return; }
    const res = await fetch('/api/admin/supabase-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accessToken: result.data.session.access_token }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg(d.error || 'Tài khoản chưa có quyền admin.'); return; }
    setMsg(''); setAuthed(true);
  }
  async function enablePush() {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        setPushMsg('Máy/trình duyệt này chưa hỗ trợ Web Push. Trên iPhone: thêm Góc Quả vào Màn hình chính, mở từ biểu tượng đó rồi bật lại.');
        return;
      }
      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!publicKey) { setPushMsg('Server chưa cấu hình khóa thông báo VAPID.'); return; }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { setPushMsg('Bạn chưa cấp quyền thông báo cho Góc Quả.'); return; }
      const registration = await navigator.serviceWorker.register('/sw.js');
      const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(publicKey.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const supabase = createSupabaseBrowserClient();
      const accessToken = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;
      const res = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription, accessToken }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Không lưu được thiết bị nhận thông báo.');
      setPushMsg('Đã bật thông báo đơn mới trên máy này. Có đơn mới, máy này sẽ nhận push kể cả khi không mở Admin.');
    } catch (e) { setPushMsg('Chưa bật được thông báo: ' + (e as Error).message); }
  }
  async function updateStatus(id: string, status: string) {
    await fetch('/api/orders', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) });
    loadAll();
  }
  async function updatePaymentStatus(id: string, paymentStatus: string) {
    await fetch(`/api/orders/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paymentStatus }) });
    loadAll();
  }
  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (uploading !== null) { setMsg('Ảnh đang tải lên Cloudinary, chờ xong rồi lưu nhé.'); return; }
    if (!editImgs.length) { setMsg('Vui lòng tải lên ít nhất 1 ảnh sản phẩm.'); return; }
    const isNew = !editing?.id;
    setSavingProduct(true);
    try {
      const res = await fetch(isNew ? '/api/products' : `/api/products/${editing!.id}`, {
        method: isNew ? 'POST' : 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...editing, image: editImgs[0], images: editImgs }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg(d.error || 'Lưu thất bại.'); return; }
      if (d.product) {
        setProducts((list) => [d.product, ...list.filter((p) => p.id !== d.product.id)]);
      }
      setEditing(null);
      setMsg(d.sheet?.message || (isNew ? 'Đã thêm mặt hàng mới.' : 'Đã cập nhật mặt hàng.'));
      window.setTimeout(loadAll, 1500);
    } catch (err) {
      setMsg('Lưu sản phẩm thất bại: ' + (err as Error).message);
    } finally {
      setSavingProduct(false);
    }
  }
  async function saveFruitSetting(product: Product) {
    const sellByFruit = sellByFruitDrafts[product.id] ?? Boolean(product.sellByFruit || product.pricePerFruit);
    const raw = fruitPriceDrafts[product.id] ?? (product.pricePerFruit ? String(product.pricePerFruit) : '');
    const pricePerFruit = raw.trim() === '' ? null : Number(raw);
    if (pricePerFruit !== null && (!Number.isFinite(pricePerFruit) || pricePerFruit < 0)) {
      setMsg('Giá theo quả phải là số tiền hợp lệ. Để trống nếu muốn shop cân và xác nhận.');
      return;
    }
    setSavingFruitPrice(product.id);
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sellByFruit, pricePerFruit }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg(d.error || 'Không lưu được setting bán theo quả.'); return; }
      const savedSellByFruit = pricePerFruit ? true : sellByFruit;
      setProducts((list) => list.map((x) => x.id === product.id ? { ...x, sellByFruit: savedSellByFruit, pricePerFruit: pricePerFruit || undefined } : x));
      setSellByFruitDrafts((drafts) => ({ ...drafts, [product.id]: savedSellByFruit }));
      setMsg(d.message || d.sheet?.message || 'Đã lưu setting bán theo quả.');
      window.setTimeout(loadAll, 1200);
    } catch (err) {
      setMsg('Không lưu được setting bán theo quả: ' + (err as Error).message);
    } finally {
      setSavingFruitPrice(null);
    }
  }
  async function deleteProduct(id: string, name: string) {
    if (!confirm(`Xóa mặt hàng "${name}"?`)) return;
    await fetch(`/api/products/${id}`, { method: 'DELETE' }); loadAll();
  }

  if (!authed) return (
    <div className="container" style={{ maxWidth: 460, paddingTop: 80 }}>
      <h1 className="serif">Admin — Góc Quả</h1>
      <p className="meta">Chỉ chủ shop vào được. Mật khẩu kiểm tra phía server (biến môi trường <code>ADMIN_PASSWORD</code>).</p>
      {msg && <div className="err">{msg}</div>}
      {supabaseConfigured() ? <>
        <div className="field"><label>Email admin Supabase</label><input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} autoComplete="email" /></div>
        <div className="field"><label>Mật khẩu Supabase</label><input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} autoComplete="current-password" /></div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 18 }}>
          <button type="button" className="btn" onClick={() => loginSupabase('in')}>Đăng nhập Supabase</button>
          <button type="button" className="btn btn-ghost" onClick={() => loginSupabase('up')}>Tạo tài khoản admin</button>
        </div>
        <p className="meta">Hoặc dùng mật khẩu quản lý cũ trong giai đoạn chuyển đổi:</p>
      </> : null}
      <form onSubmit={login}><div className="field"><label>Mật khẩu quản lý</label><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
      <button className="btn" style={{ width: '100%' }}>Vào trang quản lý</button></form>
      <p><a href="/">← Về trang bán hàng</a></p>
    </div>
  );

  const shownOrders = orders.filter((o) => statusFilter === 'Tất cả' || o.status === statusFilter);

  return (
    <div>
      <header className="topbar"><div className="container topbar-in">
        <a className="logo serif" href="/"><img src="/logo.svg" alt="Góc Quả" width="34" height="34" />Góc Quả<span>.</span></a><b className="admin-title">Trang quản lý</b>
        <span style={{ flex: 1 }} /><a className="btn btn-ghost btn-sm" href="/">Xem shop</a>
        <button className="btn btn-ghost btn-sm" onClick={async () => { await fetch('/api/admin/login', { method: 'DELETE' }).catch(() => {}); const supabase = createSupabaseBrowserClient(); if (supabase) await supabase.auth.signOut(); setAuthed(false); }}>Đăng xuất</button>
      </div></header>
      <main className="container" style={{ paddingTop: 20 }}>
        <div className="chips">
          <button className={tab === 'dashboard' ? 'chip active' : 'chip'} onClick={() => setTab('dashboard')}>Tổng quan</button>
          <button className={tab === 'orders' ? 'chip active' : 'chip'} onClick={() => setTab('orders')}>Đơn hàng</button>
          <button className={tab === 'products' ? 'chip active' : 'chip'} onClick={() => setTab('products')}>Mặt hàng</button>
          <button className={tab === 'settings' ? 'chip active' : 'chip'} onClick={() => setTab('settings')}>Cài đặt Sheet</button>
        </div>
        {newOrderAlert && <div className="ok-box" role="alert" style={{ marginBottom: 14, borderColor: '#c9a24a', fontWeight: 800 }}>🔔 {newOrderAlert} <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 10 }} onClick={() => { setNewOrderAlert(''); setTab('orders'); }}>Xem đơn</button></div>}
        {msg && <div className="ok-box" style={{ marginBottom: 14 }}>{msg}</div>}
        <div className="ok-box" style={{ marginBottom: 14 }}>
          <b>Thông báo đơn mới</b>
          <p className="meta" style={{ margin: '6px 0 10px' }}>Admin đang mở trang sẽ nhận realtime. Bật push để điện thoại/máy này nhận thông báo kể cả khi không mở Admin. iPhone cần thêm web vào Màn hình chính trước.</p>
          <button type="button" className="btn btn-sm" onClick={enablePush}>Bật thông báo trên máy này</button>
          {pushMsg ? <p className="meta" role="status" style={{ marginTop: 10, fontWeight: 700 }}>{pushMsg}</p> : null}
        </div>

        {tab === 'dashboard' && <AdminDashboard orders={orders} products={products} />}

        {tab === 'orders' && <>
          <div className="chips">{['Tất cả', ...STATUSES].map((s) => <button key={s} className={statusFilter === s ? 'chip active' : 'chip'} onClick={() => setStatusFilter(s)}>{s}</button>)}</div>
          {shownOrders.length === 0 ? <p>Chưa có đơn nào ở trạng thái này.</p> : (
            <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Mã đơn / Ngày nhận</th><th>Khách hàng</th><th>Mặt hàng</th><th>Tổng tiền</th><th>Thanh toán</th><th>Trạng thái</th></tr></thead><tbody>
              {shownOrders.map((o) => <tr key={o.id}>
                <td><b>{o.id}</b><br /><span className="meta">{new Date(o.createdAt).toLocaleString('vi-VN')}<br />Giao: {o.deliveryDate}</span></td>
                <td><b>{o.customerName}</b><br />{o.phone}<br /><span className="meta">{o.address}</span>{o.note ? <><br /><span className="meta">📝 {o.note}</span></> : null}</td>
                <td>{(() => {
                  const fruitItems = o.items.filter((i) => (i.unit === 'quả' && !i.price) || (/×\s*[0-9]+(?:[.,][0-9]+)?\s*quả/i.test(i.name) && /theo quả cần cân/i.test(o.note || '')));
                  const regularItems = o.items.filter((i) => !fruitItems.includes(i));
                  const needsConfirm = o.requiresWeightConfirmation || fruitItems.length > 0 || /theo quả cần cân/i.test(o.note || '');
                  return <>
                    {regularItems.length > 0 && <div><b>Phần giá đã chốt</b>{regularItems.map((i, idx) => <div key={`r-${idx}`}>{i.name} × {i.qty} {i.unit} — {formatVND(i.total)}</div>)}</div>}
                    {fruitItems.length > 0 && <div style={{ marginTop: regularItems.length ? 10 : 0, background: '#fff4d6', border: '1px solid #e6c56f', borderRadius: 12, padding: 10 }}>
                      <b>Theo quả — cần cân & xác nhận</b>
                      {fruitItems.map((i, idx) => <div key={`f-${idx}`}>{i.name} × {i.qty} {i.unit} — chưa có giá cố định</div>)}
                      <div className="meta">Gọi/Zalo khách để xác nhận cân nặng và tiền cuối trước khi giao/thu phần này.</div>
                    </div>}
                    {needsConfirm && fruitItems.length === 0 && <div className="pill warn" style={{ marginTop: 8 }}>Có phần theo quả cần cân & xác nhận — xem ghi chú đơn</div>}
                  </>;
                })()}</td>
                <td><b>{formatVND(o.total)}</b>{(o.requiresWeightConfirmation || o.items.some((i) => i.unit === 'quả' && !i.price)) ? <><br /><span className="pill warn">Chưa gồm tiền phần theo quả</span></> : null}<br /><span className="meta">Ship {o.shippingFee === 0 ? '0đ' : formatVND(o.shippingFee)}</span>{o.requiresWeightConfirmation ? <><br /><span className="meta">Phần theo quả chờ cân/xác nhận</span></> : null}</td>
                <td>{o.paymentMethod}<br /><select value={o.paymentStatus} onChange={(e) => updatePaymentStatus(o.id, e.target.value)} style={{ padding: '8px 10px' }} aria-label={`Trạng thái thanh toán đơn ${o.id}`}><option>Chưa thanh toán</option><option>Đã thanh toán</option></select>{o.paymentCode ? <><br /><span className="meta">Mã CK: {o.paymentCode}</span></> : null}{o.paymentTransactionId ? <><br /><span className="meta">SePay #{o.paymentTransactionId}{o.paidAmount ? ` · ${formatVND(o.paidAmount)}` : ''}</span></> : null}</td>
                <td><select value={o.status} onChange={(e) => updateStatus(o.id, e.target.value)} style={{ padding: '8px 10px' }}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
              </tr>)}
            </tbody></table></div>
          )}
        </>}

        {tab === 'products' && <>
          <div className="ok-box" style={{ marginBottom: 14 }}>{productSource.startsWith('sheet') ? 'Danh sách đang lấy từ Google Sheet — tab SanPham. Thêm sản phẩm mới tại đây sẽ tự tải ảnh lên Cloudinary và ghi vào Sheet. Hai cột “Bán theo quả?” và “Giá theo quả” lưu thẳng vào cột R/Q của Sheet.' : 'Danh sách đang lấy từ file local.'}</div>
          <button className="btn" style={{ marginBottom: 14 }} onClick={startAddProduct}>+ Thêm sản phẩm</button>
          {editing && <form onSubmit={saveProduct} style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 20, padding: 18, marginBottom: 16 }}>
            <h3 className="serif" style={{ marginTop: 0 }}>{editing.id ? 'Sửa mặt hàng' : 'Thêm sản phẩm mới'}</h3>
            {!editing.id && <p className="meta">Điền thông tin, chọn tối đa 3 ảnh để tự tải lên Cloudinary, rồi bấm “Thêm vào Sheet”. Ảnh đầu tiên là ảnh bìa.</p>}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="field"><label>Tên *</label><input value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required /></div>
              <div className="field"><label>Giá (VND) *</label><input type="number" value={editing.price || ''} onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })} required /></div>
              <div className="field"><label>Bán theo quả?</label><select value={editing.sellByFruit || editing.pricePerFruit ? 'Có' : 'Không'} onChange={(e) => setEditing({ ...editing, sellByFruit: e.target.value === 'Có' })}><option>Không</option><option>Có</option></select></div>
              <div className="field"><label>Giá theo quả (VND/quả) — có giá thì không tách đơn; để trống thì shop cân/xác nhận</label><input type="number" min="0" value={editing.pricePerFruit ?? ''} onChange={(e) => setEditing({ ...editing, sellByFruit: e.target.value === '' ? editing.sellByFruit : true, pricePerFruit: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>
              <div className="field"><label>Giá cũ (VND) — để trống nếu không giảm giá</label><input type="number" min="0" value={editing.oldPrice ?? ''} onChange={(e) => setEditing({ ...editing, oldPrice: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>
              <div className="field"><label>Đơn vị *</label><input value={editing.unit || ''} onChange={(e) => setEditing({ ...editing, unit: e.target.value })} placeholder="kg / hộp 500g / quả" required /></div>
              <div className="field"><label>Tồn kho *</label><input type="number" min="0" value={editing.stock ?? ''} onChange={(e) => setEditing({ ...editing, stock: Number(e.target.value) })} required /></div>
              <div className="field"><label>Danh mục *</label><select value={editing.category || ''} onChange={(e) => setEditing({ ...editing, category: e.target.value })} required>
                <option value="">— Chọn danh mục —</option>
                {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                {editing.category && !categories.some((c) => c.name === editing.category) ? <option value={editing.category}>{editing.category}</option> : null}
              </select></div>
              <div className="field"><label>Xuất xứ</label><input value={editing.origin || ''} onChange={(e) => setEditing({ ...editing, origin: e.target.value })} placeholder="VD: Hòa Lộc, Tiền Giang" /></div>
              <div className="field"><label>Mùa</label><select value={editing.season || 'Quanh năm'} onChange={(e) => setEditing({ ...editing, season: e.target.value })}><option>Quanh năm</option><option>Xuân</option><option>Hạ</option><option>Thu</option><option>Đông</option></select></div>
              <div className="field"><label>Nhãn</label><input value={editing.tag || ''} onChange={(e) => setEditing({ ...editing, tag: e.target.value })} placeholder="VD: Bán chạy / Mới / Giảm giá" /></div>
              <div className="field"><label>Emoji</label><input value={editing.emoji || ''} onChange={(e) => setEditing({ ...editing, emoji: e.target.value })} /></div>
              <div className="field"><label>Đánh giá (0–5)</label><input type="number" min="0" max="5" step="0.1" value={editing.rating ?? 5} onChange={(e) => setEditing({ ...editing, rating: Number(e.target.value) })} /></div>
            </div>
            <div className="field"><label>Ảnh sản phẩm * — tối đa 3 ảnh (ảnh 1 là ảnh bìa)</label>
              {settings?.cloudinary?.configured ? <p className="meta" style={{ margin: '0 0 8px' }}>Đã nối Cloudinary ({settings.cloudinary.cloudName}). Chọn nhiều ảnh cùng lúc để tự tải lên, hoặc tải/dán link từng ảnh.</p>
              : <p className="meta" style={{ margin: '0 0 8px' }}>Chưa cấu hình Cloudinary — dán link ảnh vào từng ô, hoặc điền Cloud Name + Upload Preset vào .env.local để bật nút tải lên.</p>}
              <label className="btn btn-ghost" style={{ display: 'inline-block', marginBottom: 10, cursor: 'pointer' }}>
                {uploading !== null ? 'Đang tải ảnh lên Cloudinary…' : 'Chọn tối đa 3 ảnh từ máy'}
                <input type="file" accept="image/*" multiple hidden disabled={uploading !== null} onChange={(e) => { uploadMany(e.target.files); e.target.value = ''; }} />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {[0, 1, 2].map((i) => (<div key={i} style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 8 }}>
                  {editImgs[i] ? <img src={editImgs[i]} alt={`Ảnh ${i + 1}`} style={{ width: '100%', height: 90, objectFit: 'cover', borderRadius: 8 }} /> : <div style={{ height: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#faf3e7', borderRadius: 8, fontSize: 13, color: 'var(--muted)' }}>Chưa có ảnh</div>}
                  <input value={editImgs[i] || ''} onChange={(e) => setImg(i, e.target.value)} placeholder={`Link ảnh ${i + 1}`} aria-label={`Link ảnh ${i + 1}`} style={{ marginTop: 6 }} />
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <label className="btn btn-ghost btn-sm" style={{ flex: 1, textAlign: 'center', cursor: 'pointer' }}>{uploading === i ? 'Đang tải…' : 'Tải lên'}<input type="file" accept="image/*" hidden onChange={(e) => { uploadImg(i, e.target.files?.[0]); e.target.value = ''; }} /></label>
                    {editImgs[i] ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setImg(i, '')}>✕</button> : null}
                  </div>
                </div>))}
              </div>
            </div>
            <div className="field"><label>Mô tả</label><textarea rows={2} value={editing.desc || ''} onChange={(e) => setEditing({ ...editing, desc: e.target.value })} /></div>
            <button className="btn" disabled={savingProduct || uploading !== null}>{savingProduct ? 'Đang thêm vào Sheet…' : uploading !== null ? 'Đang tải ảnh…' : editing.id ? 'Lưu mặt hàng' : 'Thêm vào Sheet'}</button> <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Hủy</button>
          </form>}
          <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Mặt hàng</th><th>Giá</th><th>Bán theo quả?</th><th>Giá theo quả</th><th>Tồn kho</th><th>Danh mục / Mùa</th><th></th></tr></thead><tbody>
            {products.map((p) => <tr key={p.id}><td>{p.emoji} <b>{p.name}</b><br /><span className="meta">{p.origin}</span></td><td><b>{formatVND(p.price)}</b> /{p.unit}{p.pricePerFruit ? <><br /><span className="meta">{formatVND(p.pricePerFruit)} /quả</span></> : null}</td><td style={{ minWidth: 150 }}>
                <select aria-label={`Bán theo quả cho ${p.name}`} value={(sellByFruitDrafts[p.id] ?? Boolean(p.sellByFruit || p.pricePerFruit)) ? 'Có' : 'Không'} onChange={(e) => setSellByFruitDrafts((d) => ({ ...d, [p.id]: e.target.value === 'Có' }))} style={{ padding: '9px 10px' }}>
                  <option>Không</option><option>Có</option>
                </select>
                <div className="meta" style={{ marginTop: 6 }}>{(sellByFruitDrafts[p.id] ?? Boolean(p.sellByFruit || p.pricePerFruit)) ? 'Trang khách hiện lựa chọn “quả”.' : 'Trang khách khóa lựa chọn “quả”.'}</div>
              </td><td style={{ minWidth: 230 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input type="number" min="0" step="1000" inputMode="numeric" aria-label={`Giá cố định theo quả cho ${p.name}`} placeholder="VD: 25000" value={fruitPriceDrafts[p.id] ?? (p.pricePerFruit ? String(p.pricePerFruit) : '')} onChange={(e) => { setFruitPriceDrafts((d) => ({ ...d, [p.id]: e.target.value })); if (e.target.value.trim() !== '') setSellByFruitDrafts((d) => ({ ...d, [p.id]: true })); }} style={{ padding: '9px 10px' }} />
                  <button type="button" className="btn btn-sm" disabled={savingFruitPrice === p.id} onClick={() => saveFruitSetting(p)}>{savingFruitPrice === p.id ? 'Đang lưu…' : 'Lưu'}</button>
                </div>
                <div className="meta" style={{ marginTop: 6 }}>Có giá/quả: giá cố định, <b>không tách đơn</b>. Bán theo quả mà để trống giá: tách phần theo quả để shop cân & xác nhận.</div>
              </td><td>{p.stock}</td><td>{p.category}<br /><span className="meta">{p.season}</span></td>
              <td>{productSource.startsWith('sheet') ? <span className="pill">Sửa trong Sheet</span> : <><button className="btn btn-ghost btn-sm" onClick={() => setEditing(p)}>Sửa</button> <button className="btn btn-ghost btn-sm" onClick={() => deleteProduct(p.id, p.name)}>Xóa</button></>}</td></tr>)}
          </tbody></table></div>
        </>}

        {tab === 'settings' && <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 20, padding: 20 }}>
          <h3 className="serif">Google Sheet</h3>
          <p><b>Đơn hàng:</b> {settings?.sheet?.label}</p>
          <p><b>Mặt hàng:</b> {settings?.products?.label}</p>
          <p><b>Ảnh sản phẩm:</b> {settings?.cloudinary?.label || '…'}</p>
          <p><b>SePay:</b> {settings?.sepay?.label || '…'}{settings?.sepay?.webhookPath ? <><br /><span className="meta">Webhook: {settings.sepay.webhookPath} · Hạn QR: {settings.sepay.ttlMinutes} phút</span></> : null}</p>
          <h4>Tab SanPham — danh sách mặt hàng</h4>
          <p>{settings?.sanPhamColumns?.map((c: string, i: number) => <span key={c} className="pill" style={{ margin: '2px' }}>{i + 1}. {c}</span>)}</p>
          <h4>Tab DonHang — đơn hàng</h4>
          <p>{settings?.columns?.map((c: string, i: number) => <span key={c} className="pill" style={{ margin: '2px' }}>{i + 1}. {c}</span>)}</p>
        </div>}
      </main>
    </div>
  );
}
