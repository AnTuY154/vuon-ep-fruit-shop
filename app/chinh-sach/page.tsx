import type { Metadata } from 'next';
import { SHOP_INFO } from '@/lib/shop-info';

export const metadata: Metadata = {
  title: 'Chính sách và điều kiện giao dịch | Góc Quả',
  description: 'Thông tin chủ shop, bảo mật, giá, xác nhận đơn qua Zalo, giao hàng, đổi trả và giải quyết khiếu nại của Góc Quả.',
};

const sections = [
  ['thong-tin-chu-shop', 'Thông tin chủ shop'],
  ['bao-mat', 'Bảo mật thông tin cá nhân'],
  ['quyen-nghia-vu', 'Quyền và nghĩa vụ các bên'],
  ['gia', 'Chính sách giá'],
  ['thanh-toan', 'Xác nhận đơn, thanh toán và hoàn tiền'],
  ['giao-hang', 'Giao hàng'],
  ['doi-tra', 'Đổi trả'],
  ['khieu-nai', 'Tiếp nhận và giải quyết khiếu nại'],
] as const;

export default function PolicyPage() {
  return (
    <main className="container policy-page">
      <a className="policy-back" href="/">← Về Góc Quả</a>
      <h1 className="serif">Chính sách và điều kiện giao dịch</h1>
      <p className="policy-intro">Trang này công khai thông tin để khách kiểm tra trước khi đặt hàng tại Góc Quả. Khách gom đơn trên website rồi gửi tin nhắn soạn sẵn qua Zalo; đơn được xác nhận khi shop phản hồi trên Zalo.</p>
      <nav className="policy-nav" aria-label="Mục chính sách">
        {sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
      </nav>

      <section id="thong-tin-chu-shop" className="policy-card">
        <h2>1. Thông tin chủ shop</h2>
        <ul>
          <li><b>Tên shop:</b> {SHOP_INFO.name}</li>
          <li><b>Địa chỉ:</b> {SHOP_INFO.address}</li>
          <li><b>Điện thoại/Zalo:</b> <a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a></li>
          <li><b>Giờ mở cửa:</b> {SHOP_INFO.openingHours}</li>
          <li><b>Chủ thể kinh doanh, mã số thuế/số đăng ký kinh doanh, người đại diện:</b> đang được cập nhật trước khi shop chính thức vận hành bán hàng trực tuyến.</li>
        </ul>
      </section>

      <section id="bao-mat" className="policy-card">
        <h2>2. Bảo mật thông tin cá nhân</h2>
        <p>Góc Quả thu thập họ tên, số điện thoại, địa chỉ giao hàng, ngày giao, ghi chú đơn hàng và thông tin cần thiết để xác nhận, giao hàng, hỗ trợ đổi trả và giải quyết khiếu nại. Nếu khách tạo tài khoản, email đăng nhập và hồ sơ khách được lưu để khách xem lại thông tin của mình.</p>
        <p>Thông tin chỉ được dùng cho vận hành đơn hàng và chăm sóc khách hàng; shop không bán thông tin cá nhân cho bên thứ ba vì mục đích quảng cáo. Dữ liệu đơn hàng được lưu trong hệ thống quản lý của shop để đối soát, xử lý khiếu nại và thực hiện nghĩa vụ kế toán/thuế theo quy định.</p>
        <p>Khách có thể gọi hoặc nhắn Zalo <a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a> để yêu cầu kiểm tra, chỉnh sửa hoặc xóa thông tin cá nhân không còn cần thiết, trừ dữ liệu shop phải lưu theo quy định pháp luật.</p>
      </section>

      <section id="quyen-nghia-vu" className="policy-card">
        <h2>3. Quyền và nghĩa vụ các bên</h2>
        <p><b>Góc Quả</b> có trách nhiệm công khai giá, thông tin hàng hóa, phí giao hàng, cách xác nhận đơn qua Zalo; xác nhận đơn; giao đúng hàng đã xác nhận; hỗ trợ đổi trả, hoàn tiền và khiếu nại theo chính sách này.</p>
        <p><b>Khách hàng</b> có trách nhiệm cung cấp thông tin liên hệ và địa chỉ chính xác, kiểm tra giỏ hàng/tổng tiền trước khi xác nhận, gửi tin nhắn đơn hàng qua Zalo, chờ shop xác nhận giá cuối/cách thanh toán và kiểm tra hàng khi nhận.</p>
        <p>Với mặt hàng bán theo quả chưa có giá cố định, website tách phần này khỏi phần giá đã chốt. Shop cân hàng thật và liên hệ xác nhận tiền cuối trước khi giao/thu tiền phần theo quả.</p>
      </section>

      <section id="gia" className="policy-card">
        <h2>4. Chính sách giá</h2>
        <p>Giá hiển thị trên website là giá bán của từng mặt hàng theo đơn vị ghi kèm. Phí giao hàng được tính riêng theo địa chỉ và hiển thị trước khi khách xác nhận đặt hàng. Tổng dự kiến được thể hiện khi gom đơn và trong tin nhắn gửi Zalo; tổng cuối cùng do shop xác nhận qua Zalo, đặc biệt với phần mua theo quả chưa có giá cố định cần cân lại.</p>
        <p>Thuế và các khoản phí khác, nếu phát sinh ngoài giá hàng và phí giao hàng đã hiển thị, sẽ được shop thông báo và chỉ thu khi khách đồng ý trước khi giao hàng.</p>
      </section>

      <section id="thanh-toan" className="policy-card">
        <h2>5. Xác nhận đơn, thanh toán và hoàn tiền</h2>
        <ul>
          <li><b>Website không nhận thanh toán trực tuyến</b> và không tạo mã QR thanh toán.</li>
          <li>Khách gom giỏ hàng, điền thông tin giao hàng trên website, bấm <b>Gửi đơn qua Zalo</b>, dán tin nhắn soạn sẵn vào Zalo và gửi cho shop.</li>
          <li>Đơn chỉ được xác nhận khi shop phản hồi trên Zalo, gồm tình trạng hàng, giá cuối, phí giao hàng và cách thanh toán trước khi giao.</li>
        </ul>
        <p>{SHOP_INFO.paymentSupport}</p>
        <p>Trường hợp đơn đã thanh toán nhưng bị hủy hợp lệ, giao thiếu hoặc thuộc diện đổi trả/hoàn tiền, shop xác nhận số tiền hoàn và hoàn theo phương thức hai bên thống nhất qua Zalo. Thời hạn hoàn tiền cụ thể được shop thông báo khi xác nhận trường hợp hoàn.</p>
      </section>

      <section id="giao-hang" className="policy-card">
        <h2>6. Giao hàng</h2>
        <p>{SHOP_INFO.shippingPolicy} Phí giao hàng ngoài 5km được làm tròn lên theo từng km vượt quá và hiển thị trước khi khách xác nhận đơn.</p>
        <p>Khách chọn ngày giao mong muốn khi gom đơn và gửi qua Zalo. Shop liên hệ xác nhận nếu cần làm rõ địa chỉ, thời gian giao, tình trạng hàng hoặc phần mua theo quả cần cân/xác nhận tiền cuối.</p>
        <p>Khu vực giao tối đa, khung giờ giao, giờ chốt đơn, đơn tối thiểu và thời gian giao dự kiến đang được shop hoàn thiện trước khi chính thức vận hành bán hàng trực tuyến.</p>
      </section>

      <section id="doi-tra" className="policy-card">
        <h2>7. Đổi trả</h2>
        <p>{SHOP_INFO.returnPolicy}</p>
        <p>Khách nên kiểm tra hàng khi nhận và liên hệ shop ngay qua điện thoại/Zalo <a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a>, gửi nội dung đơn đã xác nhận qua Zalo cùng hình ảnh tình trạng hàng để shop kiểm tra và hướng dẫn đổi hàng hoặc hoàn tiền nếu thuộc diện áp dụng.</p>
      </section>

      <section id="khieu-nai" className="policy-card">
        <h2>8. Tiếp nhận và giải quyết khiếu nại</h2>
        <p>Khách gửi phản ánh/khiếu nại qua điện thoại hoặc Zalo <a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a>, kèm nội dung đơn đã gửi/xác nhận qua Zalo và nội dung cần xử lý.</p>
        <p>Shop tiếp nhận, kiểm tra đơn hàng/giao dịch, liên hệ lại để làm rõ nếu cần và thông báo phương án xử lý. Thời hạn phản hồi và giải quyết cụ thể đang được shop hoàn thiện trước khi chính thức vận hành bán hàng trực tuyến.</p>
      </section>
    </main>
  );
}
