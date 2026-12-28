'use client';

import { useMemo, useState } from 'react';
import type { Order, Product } from '@/lib/types';
import { formatVND } from '@/lib/types';

type Period = 7 | 30 | 90 | 365 | 0;
type ProductSale = { name: string; category: string; qty: number; revenue: number; orders: number };

const DAY = 86_400_000;
const PERIODS: { value: Period; label: string }[] = [
  { value: 7, label: '7 ngày' },
  { value: 30, label: '30 ngày' },
  { value: 90, label: '90 ngày' },
  { value: 365, label: '12 tháng' },
  { value: 0, label: 'Tất cả' },
];

function vnDateKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

function shortDate(key: string) {
  const [, m, d] = key.split('-');
  return `${d}/${m}`;
}

function pct(part: number, total: number) {
  return total ? (part / total) * 100 : 0;
}

function delta(current: number, previous: number) {
  if (!previous) return current ? 'Mới có dữ liệu' : 'Chưa có dữ liệu kỳ trước';
  const value = ((current - previous) / previous) * 100;
  return `${value >= 0 ? '▲' : '▼'} ${Math.abs(value).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% so với kỳ trước`;
}

function isTestOrder(order: Order) {
  return /test/i.test(`${order.id} ${order.customerName} ${order.note}`);
}

function productSales(orders: Order[], products: Product[]) {
  const map = new Map<string, ProductSale>();
  const add = (name: string, category: string, qty: number, revenue: number) => {
    const key = name.trim().toLowerCase();
    const current = map.get(key) || { name, category, qty: 0, revenue: 0, orders: 0 };
    current.qty += qty;
    current.revenue += revenue;
    current.orders += 1;
    map.set(key, current);
  };

  for (const order of orders) {
    let matchedSheetItem = false;
    for (const item of order.items) {
      const product = products.find((p) => p.id === item.productId || p.name === item.name);
      if (product) {
        add(product.name, product.category, item.qty, item.total);
        matchedSheetItem = true;
        continue;
      }
      // Đơn đọc từ Sheet gộp mặt hàng thành một chuỗi, ví dụ:
      // "Dưa hấu ruột đỏ × 1 kg" hoặc nhiều món nối bằng dấu phẩy/chấm phẩy.
      for (const p of products) {
        const escaped = p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = item.name.match(new RegExp(`${escaped}\\s*[×x]\\s*([0-9]+(?:[.,][0-9]+)?)\\s*([^,;]*)`, 'i'));
        if (!match) continue;
        const qty = Number(match[1].replace(',', '.')) || 0;
        const unit = match[2].trim().toLowerCase();
        const unitPrice = unit.includes('quả') && p.pricePerFruit ? p.pricePerFruit : p.price;
        add(p.name, p.category, qty, qty * unitPrice);
        matchedSheetItem = true;
      }
      if (!matchedSheetItem && item.name) add(item.name, 'Chưa phân loại', item.qty, item.total);
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
}

function BarList({ rows, format = formatVND }: { rows: { label: string; value: number; note?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="dash-empty">Chưa có dữ liệu trong kỳ này.</p>;
  return (
    <div className="bar-list">
      {rows.map((row) => (
        <div className="bar-row" key={row.label}>
          <div className="bar-label"><span>{row.label}</span><b>{format(row.value)}</b></div>
          <div className="bar-track"><span style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }} /></div>
          {row.note && <div className="meta">{row.note}</div>}
        </div>
      ))}
    </div>
  );
}

export default function AdminDashboard({ orders, products }: { orders: Order[]; products: Product[] }) {
  const [period, setPeriod] = useState<Period>(30);
  const now = Date.now();
  const start = period ? now - period * DAY : 0;
  const previousStart = period ? start - period * DAY : 0;

  const data = useMemo(() => {
    const inPeriod = orders.filter((o) => {
      const t = new Date(o.createdAt).getTime();
      return !period || (t >= start && t <= now);
    });
    const previous = period
      ? orders.filter((o) => {
          const t = new Date(o.createdAt).getTime();
          return t >= previousStart && t < start;
        })
      : [];
    const valid = inPeriod.filter((o) => o.status !== 'Đã hủy');
    const previousValid = previous.filter((o) => o.status !== 'Đã hủy');
    const revenue = valid.reduce((s, o) => s + o.total, 0);
    const previousRevenue = previousValid.reduce((s, o) => s + o.total, 0);
    const merchandise = valid.reduce((s, o) => s + o.subtotal, 0);
    const shipping = valid.reduce((s, o) => s + o.shippingFee, 0);
    const paid = valid.filter((o) => o.paymentStatus === 'Đã thanh toán');
    const unpaid = valid.filter((o) => o.paymentStatus !== 'Đã thanh toán');
    const customers = new Map<string, { name: string; phone: string; orders: number; revenue: number; last: string }>();
    for (const o of valid) {
      const key = o.phone || o.customerName;
      const current = customers.get(key) || { name: o.customerName, phone: o.phone, orders: 0, revenue: 0, last: o.createdAt };
      current.orders += 1;
      current.revenue += o.total;
      if (o.createdAt > current.last) current.last = o.createdAt;
      customers.set(key, current);
    }
    const customerRows = [...customers.values()].sort((a, b) => b.revenue - a.revenue);
    const repeatCustomers = customerRows.filter((c) => c.orders > 1).length;

    const days = period || Math.max(1, Math.ceil((now - Math.min(...orders.map((o) => new Date(o.createdAt).getTime()), now)) / DAY));
    const chartDays = Math.min(days, 30);
    const daily = Array.from({ length: chartDays }, (_, i) => {
      const date = new Date(now - (chartDays - 1 - i) * DAY);
      const key = vnDateKey(date);
      const dayOrders = valid.filter((o) => vnDateKey(new Date(o.createdAt)) === key);
      return {
        key,
        label: shortDate(key),
        revenue: dayOrders.reduce((s, o) => s + o.total, 0),
        orders: dayOrders.length,
      };
    });

    const sales = productSales(valid, products);
    const categories = new Map<string, number>();
    for (const sale of sales) categories.set(sale.category, (categories.get(sale.category) || 0) + sale.revenue);

    const statuses = ['Mới', 'Đang chuẩn bị', 'Đang giao', 'Hoàn thành', 'Đã hủy'].map((status) => ({
      label: status,
      value: inPeriod.filter((o) => o.status === status).length,
    }));
    const payments = ['COD', 'Chuyển khoản', 'SePay QR'].map((method) => {
      const rows = valid.filter((o) => o.paymentMethod === method);
      return { label: method, value: rows.reduce((s, o) => s + o.total, 0), note: `${rows.length} đơn` };
    }).filter((r) => r.value > 0);

    const weekdayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const weekdays = weekdayNames.map((label, day) => {
      const rows = valid.filter((o) => {
        const vn = new Date(new Date(o.createdAt).toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }));
        return vn.getDay() === day;
      });
      return { label, value: rows.reduce((s, o) => s + o.total, 0), note: `${rows.length} đơn` };
    });
    const hours = Array.from({ length: 15 }, (_, i) => i + 6).map((hour) => {
      const count = valid.filter((o) => {
        const vnHour = Number(new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Bangkok', hour: '2-digit', hour12: false,
        }).format(new Date(o.createdAt)));
        return vnHour === hour;
      }).length;
      return { hour, count };
    });

    const inventoryValue = products.reduce((s, p) => s + p.price * Math.max(0, p.stock), 0);
    const inventoryRows = products.map((p) => {
      const sale = sales.find((s) => s.name === p.name);
      const soldPerDay = sale ? sale.qty / Math.max(1, days) : 0;
      const daysCover = soldPerDay > 0 ? p.stock / soldPerDay : null;
      return { product: p, sold: sale?.qty || 0, revenue: sale?.revenue || 0, daysCover };
    }).sort((a, b) => {
      const rank = (x: typeof a) => x.product.stock <= 0 ? 0 : x.product.stock <= 10 ? 1 : x.sold === 0 ? 2 : 3;
      return rank(a) - rank(b) || a.product.stock - b.product.stock;
    });

    const todayKey = vnDateKey(new Date());
    const tomorrowKey = vnDateKey(new Date(now + DAY));
    const deliveryToday = valid.filter((o) => o.deliveryDate === todayKey && o.status !== 'Hoàn thành');
    const deliveryTomorrow = valid.filter((o) => o.deliveryDate === tomorrowKey && o.status !== 'Hoàn thành');
    const expiredQr = valid.filter((o) => o.paymentMethod === 'SePay QR' && o.paymentStatus !== 'Đã thanh toán'
      && o.paymentExpiresAt && new Date(o.paymentExpiresAt).getTime() < now);

    return {
      inPeriod, valid, revenue, previousRevenue, merchandise, shipping, paid, unpaid,
      customerRows, repeatCustomers, daily, sales,
      categories: [...categories.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
      statuses, payments, weekdays, hours, inventoryValue, inventoryRows,
      deliveryToday, deliveryTomorrow, expiredQr,
      cancelled: inPeriod.filter((o) => o.status === 'Đã hủy').length,
      testOrders: inPeriod.filter(isTestOrder).length,
      days,
    };
  }, [orders, products, period, start, previousStart, now]);

  const maxDaily = Math.max(1, ...data.daily.map((d) => d.revenue));
  const maxHour = Math.max(1, ...data.hours.map((h) => h.count));
  const aov = data.valid.length ? data.revenue / data.valid.length : 0;
  const itemsPerOrder = data.valid.length
    ? data.valid.reduce((s, o) => s + o.totalQty, 0) / data.valid.length
    : 0;
  const paidAmount = data.paid.reduce((s, o) => s + o.total, 0);
  const unpaidAmount = data.unpaid.reduce((s, o) => s + o.total, 0);
  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 10);
  const outStock = products.filter((p) => p.stock <= 0);
  const noSales = data.inventoryRows.filter((r) => r.sold === 0);

  return (
    <section className="dashboard">
      <div className="dash-head">
        <div>
          <h2 className="serif">Tổng quan cửa hàng</h2>
          <p>Nhìn nhanh tiền, đơn, khách và hàng tồn. Doanh thu dưới đây là đơn không hủy, đã gồm phí ship; tiền hàng được tách riêng.</p>
        </div>
        <div className="chips dash-period" aria-label="Chọn kỳ phân tích">
          {PERIODS.map((p) => (
            <button key={p.value} className={period === p.value ? 'chip active' : 'chip'} onClick={() => setPeriod(p.value)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {data.testOrders > 0 && (
        <div className="dash-alert">
          <b>Lưu ý dữ liệu:</b> kỳ này có {data.testOrders} đơn có dấu hiệu là đơn test. Số liệu đang tính cả các đơn đó; nên hủy/xóa đơn test để báo cáo bán thật sạch.
        </div>
      )}

      <div className="kpi-grid">
        <article className="kpi-card primary">
          <span>Doanh thu</span><strong>{formatVND(data.revenue)}</strong>
          <small>{delta(data.revenue, data.previousRevenue)}</small>
        </article>
        <article className="kpi-card">
          <span>Đơn không hủy</span><strong>{data.valid.length}</strong>
          <small>{data.cancelled} đơn hủy · tỷ lệ hủy {pct(data.cancelled, data.inPeriod.length).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</small>
        </article>
        <article className="kpi-card">
          <span>Giá trị đơn trung bình</span><strong>{formatVND(Math.round(aov))}</strong>
          <small>{itemsPerOrder.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} đơn vị hàng/đơn</small>
        </article>
        <article className="kpi-card">
          <span>Đã thu / chờ thu</span><strong>{formatVND(paidAmount)}</strong>
          <small>Còn chờ thu {formatVND(unpaidAmount)} từ {data.unpaid.length} đơn</small>
        </article>
        <article className="kpi-card">
          <span>Khách mua lại</span><strong>{data.repeatCustomers}/{data.customerRows.length}</strong>
          <small>Tỷ lệ khách quay lại {pct(data.repeatCustomers, data.customerRows.length).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</small>
        </article>
        <article className="kpi-card">
          <span>Giá trị tồn kho bán lẻ</span><strong>{formatVND(data.inventoryValue)}</strong>
          <small>{outStock.length} món hết hàng · {lowStock.length} món sắp hết</small>
        </article>
      </div>

      <div className="dash-grid two">
        <article className="dash-panel wide">
          <div className="panel-head">
            <div><h3>Doanh thu theo ngày</h3><p>{data.daily.length} ngày gần nhất trong kỳ đã chọn</p></div>
            <b>{formatVND(data.merchandise)} tiền hàng</b>
          </div>
          <div className="daily-chart" aria-label="Biểu đồ doanh thu theo ngày">
            {data.daily.map((day, index) => (
              <div className="daily-col" key={day.key} title={`${day.label}: ${formatVND(day.revenue)} · ${day.orders} đơn`}>
                <span className="daily-value">{day.revenue ? `${Math.round(day.revenue / 1000)}k` : ''}</span>
                <span className="daily-bar" style={{ height: `${Math.max(3, (day.revenue / maxDaily) * 150)}px` }} />
                <span className="daily-label">{index % 5 === 0 || index === data.daily.length - 1 ? day.label : ""}</span>
              </div>
            ))}
          </div>
          <div className="dash-split">
            <span>Phí ship thu từ khách <b>{formatVND(data.shipping)}</b></span>
            <span>Đơn miễn ship <b>{data.valid.filter((o) => o.shippingFee === 0).length}/{data.valid.length}</b></span>
            <span>Doanh thu/ngày <b>{formatVND(Math.round(data.revenue / Math.max(1, data.days)))}</b></span>
          </div>
        </article>

        <article className="dash-panel">
          <div className="panel-head"><div><h3>Việc cần xử lý</h3><p>Ưu tiên vận hành hôm nay</p></div></div>
          <ul className="action-list">
            <li><b>{data.valid.filter((o) => o.status === 'Mới').length}</b><span>đơn mới chưa chuẩn bị</span></li>
            <li><b>{data.deliveryToday.length}</b><span>đơn giao hôm nay chưa hoàn thành</span></li>
            <li><b>{data.deliveryTomorrow.length}</b><span>đơn giao ngày mai</span></li>
            <li><b>{data.valid.filter((o) => o.requiresWeightConfirmation || o.items.some((i) => i.unit === 'quả' && !i.price) || /theo quả cần cân/i.test(o.note || '')).length}</b><span>đơn có phần theo quả cần cân & xác nhận</span></li>
            <li><b>{data.expiredQr.length}</b><span>đơn SePay QR quá hạn chưa thanh toán</span></li>
            <li><b>{outStock.length + lowStock.length}</b><span>mặt hàng hết/sắp hết tồn kho</span></li>
            <li><b>{products.filter((p) => !(p.sellByFruit || p.pricePerFruit)).length}</b><span>mặt hàng chưa bật bán theo quả</span></li>
          </ul>
        </article>
      </div>

      <div className="dash-grid three">
        <article className="dash-panel">
          <div className="panel-head"><div><h3>Trạng thái đơn</h3><p>Đơn đang nằm ở khâu nào</p></div></div>
          <BarList rows={data.statuses} format={(n) => `${n} đơn`} />
        </article>
        <article className="dash-panel">
          <div className="panel-head"><div><h3>Thanh toán</h3><p>Doanh thu theo cách khách trả</p></div></div>
          <BarList rows={data.payments} />
        </article>
        <article className="dash-panel">
          <div className="panel-head"><div><h3>Danh mục bán tốt</h3><p>Tiền hàng ước tính theo món đã bán</p></div></div>
          <BarList rows={data.categories} />
        </article>
      </div>

      <div className="dash-grid two">
        <article className="dash-panel">
          <div className="panel-head"><div><h3>Mặt hàng bán chạy</h3><p>Xếp theo tiền hàng trong kỳ</p></div></div>
          <BarList rows={data.sales.slice(0, 8).map((s) => ({
            label: s.name,
            value: s.revenue,
            note: `${s.qty.toLocaleString('vi-VN')} đơn vị · ${s.orders} đơn có mua`,
          }))} />
        </article>

        <article className="dash-panel">
          <div className="panel-head"><div><h3>Nhịp bán trong tuần</h3><p>Ngày nào nên chuẩn bị nhiều hàng hơn</p></div></div>
          <BarList rows={data.weekdays} />
          <h4 className="dash-subtitle">Giờ khách đặt đơn (6h–20h)</h4>
          <div className="hour-chart">
            {data.hours.map((h) => (
              <div key={h.hour} title={`${h.hour}h: ${h.count} đơn`}>
                <span style={{ height: `${Math.max(4, (h.count / maxHour) * 72)}px` }} />
                <small>{h.hour}</small>
              </div>
            ))}
          </div>
        </article>
      </div>

      <div className="dash-grid two">
        <article className="dash-panel">
          <div className="panel-head"><div><h3>Tồn kho cần chú ý</h3><p>Hết hàng, sắp hết và hàng chưa bán được</p></div></div>
          <div className="mini-table">
            {data.inventoryRows.slice(0, 10).map(({ product, sold, daysCover }) => (
              <div key={product.id}>
                <span><b>{product.name}</b><small>{product.category} · đã bán {sold.toLocaleString('vi-VN')} {product.unit} trong kỳ</small></span>
                <span className={product.stock <= 0 ? 'stock-danger' : product.stock <= 10 ? 'stock-warn' : ''}>
                  <b>{product.stock} {product.unit}</b>
                  <small>{daysCover === null ? 'Chưa đủ dữ liệu tốc độ bán' : `Đủ khoảng ${Math.max(0, Math.round(daysCover))} ngày`}</small>
                </span>
              </div>
            ))}
          </div>
          <p className="meta">{noSales.length} mặt hàng chưa phát sinh bán trong kỳ. Với trái cây tươi, đây là nhóm cần kiểm tra độ chín, giá và khả năng hao hụt trước.</p>
        </article>

        <article className="dash-panel">
          <div className="panel-head"><div><h3>Khách hàng giá trị nhất</h3><p>Theo tổng tiền đơn không hủy trong kỳ</p></div></div>
          {data.customerRows.length ? (
            <div className="mini-table">
              {data.customerRows.slice(0, 8).map((customer) => (
                <div key={customer.phone || customer.name}>
                  <span><b>{customer.name}</b><small>{customer.phone} · {customer.orders} đơn</small></span>
                  <span><b>{formatVND(customer.revenue)}</b><small>Lần cuối {new Date(customer.last).toLocaleDateString('vi-VN')}</small></span>
                </div>
              ))}
            </div>
          ) : <p className="dash-empty">Chưa có khách hàng trong kỳ này.</p>}
        </article>
      </div>

      <article className="dash-panel roadmap">
        <div className="panel-head">
          <div>
            <h3>Lộ trình dữ liệu: 1 cửa hàng → toàn quốc</h3>
            <p>Dashboard hiện dùng dữ liệu đơn hàng và tồn kho đang có. Muốn biết lãi thật và mở rộng chắc, cần bổ sung dần các dữ liệu dưới đây.</p>
          </div>
        </div>
        <div className="roadmap-grid">
          <div>
            <b>Hiện tại: 1 cửa hàng</b>
            <ul>
              <li>Doanh thu, đơn, giá trị đơn trung bình</li>
              <li>Món/danh mục bán chạy, giờ và ngày cao điểm</li>
              <li>Khách mua lại, tiền chờ thu, tồn kho sắp hết</li>
            </ul>
          </div>
          <div>
            <b>Bổ sung để biết lãi và hao hụt</b>
            <ul>
              <li>Giá nhập/giá vốn từng lô, nhà cung cấp, ngày nhập</li>
              <li>Hạn dùng/độ chín, số kg hỏng, giảm giá xả hàng</li>
              <li>Chi phí ship thật, đóng gói, nhân công, mặt bằng</li>
            </ul>
          </div>
          <div>
            <b>Khi mở thêm điểm bán</b>
            <ul>
              <li>Doanh thu/lãi theo cửa hàng, khu vực và kênh bán</li>
              <li>Tồn kho, hao hụt, hết hàng theo từng điểm</li>
              <li>Thời gian giao, đổi trả và lý do hủy theo khu vực</li>
            </ul>
          </div>
        </div>
      </article>
    </section>
  );
}
