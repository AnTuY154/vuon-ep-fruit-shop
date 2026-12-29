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

type Lang = 'vi' | 'en';
const TEXT = {
  vi: {
    passwordPlaceholder:'Tối thiểu 8 ký tự', hide:'Ẩn', show:'Hiện', password:'Mật khẩu',
    account:'Mở tài khoản của bạn', cart:'Mở giỏ hàng', seasonalFruit:'Trái cây tươi theo mùa',
    searchPlaceholder:'Tìm xoài, cam, dưa hấu…', searchFruit:'Tìm trái cây', thanksLabel:'Lời cảm ơn',
    thanks1:(name:string)=>name?`Cảm ơn ${name}`:'Cảm ơn quý khách', thanks2:'Cảm ơn bạn đã luôn ủng hộ cửa hàng nhà em!',
    tagline:'Nhà vườn gia đình • Trái cây tươi mỗi ngày • Giao theo ngày bạn chọn',
    loading:'Đang tải trái cây…', noResults:'Không tìm thấy mặt hàng nào khớp. Thử từ khóa khác nhé.',
    viewDetail:(n:string)=>`Xem chi tiết ${n}`, weighConfirm:'Cân & xác nhận', fixedPerPiece:'Giá cố định/quả',
    weighBeforeDelivery:'Shop cân và xác nhận tiền trước khi giao', chooseUnit:(n:string)=>`Chọn đơn vị cho ${n}`,
    buyByPiece:'Mua theo quả', notByPiece:'Mặt hàng này chưa bán theo quả', quantity:(n:string)=>`Số lượng ${n}`,
    decrease:(n:string)=>`Giảm số lượng ${n}`, increase:(n:string)=>`Tăng số lượng ${n}`,
    enterQty:(n:string,u:string,kg:boolean)=>`Nhập số lượng ${n} theo ${u}${kg?', có thể nhập lẻ như 2,5':''}`,
    exampleDecimal:'VD: 2,5', soldOut:'Hết hàng', addWeigh:(q:string)=>`Thêm ${q} quả · shop cân & xác nhận`,
    total:(v:string)=>`Tổng ${v}`, inCart:(q:string,u:string)=>` · Đã có ${q} ${u} trong giỏ`,
    addToCart:(q:string,u:string)=>`Thêm ${q} ${u} vào giỏ`,
    footerDesc:'Nhà vườn gia đình — 30 năm chọn quả kỹ bằng kinh nghiệm, trái cây tươi mỗi ngày, giao theo ngày bạn chọn.',
    call:(n:string)=>`Gọi ${n}`, messageZalo:'Nhắn Zalo', visitShop:'Ghé shop', address:'Địa chỉ', openingHours:'Giờ mở cửa',
    delivery:'Giao hàng', policies:'Chính sách', policyNav:'Chính sách Góc Quả', shopOwner:'Thông tin chủ shop',
    privacy:'Bảo mật thông tin', pricePolicy:'Chính sách giá', paymentRefund:'Thanh toán & hoàn tiền', returns:'Đổi trả',
    complaints:'Khiếu nại', map:'Bản đồ', directions:'Chỉ đường ↗', mapTitle:'Bản đồ Góc Quả — 61 Vân Hồ 3, Hai Bà Trưng, Hà Nội',
    openDirections:'Mở chỉ đường tới Góc Quả', mainNav:'Điều hướng chính', home:'Trang chủ', orders:'Đơn hàng', accountShort:'Tài khoản',
    cartHas:(q:string)=>`Giỏ hàng có ${q} sản phẩm`, close:'Đóng', viewImage:(i:number,n:string)=>`Xem ảnh ${i} của ${n}`,
    season:'Mùa', remaining:'Còn', fruitNoFixedTitle:'Mặt hàng này bán theo quả nhưng chưa có giá cố định.',
    fruitNoFixedBody:'Shop sẽ cân quả thật và gọi/Zalo xác nhận tiền cuối trước khi giao. Cần hỏi nhanh, bạn gọi ',
    or:' hoặc ', fixedNoSplit:'Giá cố định theo quả — đơn không tách phần này.', waitingWeigh:'Chờ cân/xác nhận',
    yourAccount:'Tài khoản của bạn', signedIn:(e:string)=>`Đã đăng nhập ${e}.`,
    accountIntro:'Đăng nhập hoặc tạo tài khoản để đặt hàng nhanh hơn.', accountPaused:'Tính năng tài khoản đang tạm ngưng.',
    authTabs:'Đăng nhập hoặc tạo tài khoản', signIn:'Đăng nhập', createAccount:'Tạo tài khoản',
    emailRegister:'Email đăng ký', emailLogin:'Email đăng nhập', confirmPassword:'Nhập lại mật khẩu',
    recipient:'Tên người nhận *', phone:'Số điện thoại *', deliveryAddress:'Địa chỉ giao hàng *',
    namePlaceholder:'VD: Nguyễn Văn Anh', phonePlaceholder:'VD: 0912345678', addressPlaceholder:'Số nhà, đường, phường, quận, Hà Nội…',
    processing:'Đang xử lý…', createAndSend:'Tạo tài khoản và gửi email xác nhận', resendConfirm:'Gửi lại email xác nhận',
    saveProfile:'Lưu hồ sơ', signOut:'Đăng xuất', yourCart:'Giỏ hàng của bạn', emptyCart:'Giỏ đang trống. Chọn vài loại quả tươi nhé.',
    fixedPart:'Phần giá đã chốt', fruitPart:'Theo quả — shop cân & xác nhận lại',
    fruitCartNote:'Phần này chưa có giá cố định theo quả. Shop sẽ cân quả thật và gọi/Zalo xác nhận tiền cuối trước khi giao. Cần hỏi nhanh: ',
    noFixedWeigh:'Chưa có giá cố định · shop cân/xác nhận', removeFromCart:(n:string)=>`Xóa ${n} khỏi giỏ`, remove:'Xóa khỏi giỏ',
    decreaseShort:(n:string)=>`Giảm ${n}`, increaseShort:(n:string)=>`Tăng ${n}`,
    enterKg:(n:string)=>`Nhập số kg ${n}, có thể nhập lẻ như 2,5`, waitingConfirm:'Chờ xác nhận', subtotal:'Tạm tính',
    shippingFee:'Phí ship', byAddress:'Tính theo địa chỉ',
    shippingHint:' Nhập địa chỉ ở bước đặt hàng để xem phí ship và tổng tiền.', checkout:'Đặt hàng →', continueShopping:'Tiếp tục mua',
    deliveryInfo:'Thông tin giao hàng', requiredNote:'Các mục * là bắt buộc — đơn hàng sẽ được ghi nhận ngay sau khi bạn gửi.',
    orderSummary:'Tóm tắt đơn hàng', fixedGoods:'Tiền hàng đã chốt', fruitNeedWeigh:'Theo quả — cần cân & xác nhận',
    noFixedPrice:'chưa có giá cố định', fruitSection:'Phần theo quả', shopWeighConfirm:'Shop cân & xác nhận',
    fruitCheckoutNote:'Shop sẽ cân quả thật và gọi/Zalo xác nhận tiền cuối trước khi giao/thu phần theo quả. Cần liên hệ shop: ',
    calculating:'Đang tính…', enterAddressCalc:'Nhập địa chỉ để tính', free:'Miễn phí', fixedPlusShip:'Đã chốt + ship',
    grandTotal:'Tổng cộng', buyerName:'Tên người mua *', desiredDate:'Ngày giao mong muốn *', paymentMethod:'Phương thức thanh toán *',
    bankTransfer:'Chuyển khoản', sepayUnavailable:' — chưa dùng khi theo quả chưa có giá',
    sepayFruitNote:'Đơn có phần theo quả chưa có giá cố định nên chưa thanh toán QR ngay, vì shop cần cân và xác nhận tiền cuối trước. Bạn chọn COD hoặc chuyển khoản sau khi shop xác nhận.',
    noteOptional:'Ghi chú (không bắt buộc)', notePlaceholder:'VD: Giao buổi chiều, gọi trước 30 phút…',
    items:(n:number)=>`Gồm ${n} món`, ship:'Ship', calculatedByAddress:'tính theo địa chỉ', codNote:'Thanh toán khi nhận hàng',
    transferNote:'Chuyển khoản trước khi giao — shop xác nhận sau khi nhận tiền', returnsLabel:'Đổi trả:',
    consent1:'Tôi đã xem giỏ hàng, tổng tiền và đồng ý với ', consentLink:'chính sách giá, thanh toán, giao hàng, đổi trả và bảo mật',
    consent2:' của Góc Quả.', sendingOrder:'Đang gửi đơn…', calculatingShip:'Đang tính phí ship…', enterAddressShip:'Nhập địa chỉ để tính ship',
    confirmOrder:'Xác nhận đặt hàng', fixedPlusShipPrefix:'đã chốt + ship ', backToCart:'Quay lại giỏ',
    orderCreatedQr:'Đơn đã tạo — quét QR để thanh toán', orderSuccess:'Đặt hàng thành công!', yourOrderCode:'Mã đơn của bạn:',
    fixedPlusShipLabel:'Phần đã chốt + ship', totalAmount:'Tổng tiền', callConfirm:'Shop sẽ gọi xác nhận trước khi giao.',
    zaloTitle:'Tin nhắn gửi Zalo cho shop',
    zaloNote:'Đơn có phần theo quả chưa có giá cố định. Mình đã soạn sẵn tin nhắn để shop cân và xác nhận nhanh. Zalo không cho web tự điền sẵn chữ vào ô chat, nên bạn bấm nút dưới đây: web sao chép tin nhắn và mở Zalo, bạn chỉ cần dán rồi gửi.',
    zaloAria:'Tin nhắn soạn sẵn gửi Zalo cho shop', copyOpenZalo:'Sao chép & mở Zalo', copyOnly:'Chỉ sao chép tin nhắn',
    paymentReceived:'Đã nhận thanh toán. Cảm ơn bạn!', qrAlt:(id:string)=>`QR thanh toán đơn ${id}`,
    transferContent:'Nội dung chuyển khoản:', savingImage:'Đang lưu ảnh…', saveQr:'Lưu ảnh QR', copyTransfer:'Sao chép nội dung chuyển khoản',
    qrPhoneHint1:'Dùng điện thoại: bấm ', qrPhoneHint2:', rồi mở app ngân hàng và chọn quét QR từ ảnh đã lưu.',
    qrExpired:'Mã QR đã hết hạn hiển thị. Nếu bạn đã chuyển khoản, shop vẫn đối soát theo mã trên; chưa chuyển thì liên hệ shop để tạo mã mới.',
    waitingPayment:'Đang chờ thanh toán', remainingTime:'còn', keepContent:(c:string)=>`Giữ nguyên nội dung ${c} để hệ thống tự xác nhận.`,
    continueShoppingFull:'Tiếp tục mua sắm',
    profileInvalid:'Bạn nhập đủ tên, số điện thoại 10 số bắt đầu bằng 0 và địa chỉ giao hàng nhé.',
    profileSaveError:'Chưa lưu được hồ sơ. Bạn thử lại sau nhé.', profileSaved:'Đã lưu hồ sơ.',
    accountPausedOrder:'Tính năng tài khoản đang tạm ngưng. Bạn vẫn đặt hàng bình thường nhé.',
    emailPasswordInvalid:'Bạn nhập email và mật khẩu tối thiểu 8 ký tự nhé.', passwordMismatch:'Mật khẩu nhập lại chưa khớp. Bạn kiểm tra lại nhé.',
    signupProfileInvalid:'Bạn nhập đủ tên người nhận, số điện thoại 10 số bắt đầu bằng 0 và địa chỉ giao hàng nhé.',
    alreadyRegistered:'Email này đã có tài khoản nên hệ thống không gửi email tạo mới. Bạn đăng nhập, hoặc bấm “Gửi lại email xác nhận” nếu chưa xác nhận.',
    confirmationSent:'Đã gửi email xác nhận tới hộp thư của bạn. Bạn kiểm tra cả mục Spam/Quảng cáo, bấm liên kết xác nhận rồi quay lại đăng nhập nhé.',
    signupSuccess:'Tạo tài khoản và đăng nhập thành công.', signinSuccess:'Đăng nhập thành công.',
    enterResendEmail:'Bạn nhập email cần gửi lại xác nhận nhé.',
    resendSent:'Đã yêu cầu gửi lại email xác nhận. Bạn kiểm tra hộp thư đến và mục Spam/Quảng cáo nhé.',
    resendError:(e:string)=>`Chưa gửi lại được email xác nhận: ${e}`, signedOut:'Đã đăng xuất.',
    shippingCalcError:'Chưa tính được phí ship.', qrDownloadError:'Không tải được ảnh QR.', qrPaymentTitle:'QR thanh toán Góc Quả',
    qrShareText:(v:string,c:string)=>`QR thanh toán ${v} — nội dung ${c}`, qrShareOpened:'Đã mở tùy chọn lưu ảnh QR.',
    qrDownloaded:'Đã tải ảnh QR xuống máy.', qrOpenedTab:'Ảnh QR đã mở ở tab mới — nhấn giữ ảnh để lưu vào điện thoại.',
    orderFailed:'Đặt hàng thất bại.',
    shippingPolicy:'Miễn phí giao hàng trong bán kính 5km từ shop. Ngoài 5km, phí giao là 5.000đ cho mỗi km vượt quá.',
    returnPolicy:'1 đổi 1 nếu hàng hỏng/dập khi nhận hàng (không áp dụng nếu không phải lỗi do vận chuyển).',
    paymentSupport:'Nếu thanh toán lỗi hoặc đã chuyển khoản mà web chưa xác nhận, bạn gọi/Zalo 0398 431 529 và gửi mã đơn để shop kiểm tra.',
    distanceCalc:'Đang tính khoảng cách và phí ship…',
    distanceEstimate:(d:string,a:string,fee:string)=>`Khoảng cách ước tính ${d}km từ ${a} — ${fee}`,
    freeShipping:'miễn phí ship.', shippingFeeIs:(v:string)=>`phí ship ${v}.`,
    copiedOpenZalo:'Đã sao chép tin nhắn. Zalo đang mở — bạn dán tin nhắn vào ô chat rồi gửi nhé.',
    copied:'Đã sao chép tin nhắn. Bạn mở Zalo, dán vào ô chat rồi gửi cho shop nhé.',
    copyFailed:'Chưa sao chép tự động được. Bạn bấm giữ/chọn toàn bộ tin nhắn phía trên để sao chép, rồi dán sang Zalo nhé.',
    language:'Ngôn ngữ / Language',
  },
  en: {
    passwordPlaceholder:'At least 8 characters', hide:'Hide', show:'Show', password:'Password',
    account:'Open your account', cart:'Open cart', seasonalFruit:'Fresh seasonal fruit',
    searchPlaceholder:'Search mango, orange, watermelon…', searchFruit:'Search fruit', thanksLabel:'Thank-you note',
    thanks1:(name:string)=>name?`Thank you, ${name}`:'Thank you, dear customer', thanks2:'Thank you for always supporting our family shop!',
    tagline:'Family orchard • Fresh fruit every day • Delivery on your chosen date',
    loading:'Loading fruit…', noResults:'No matching items found. Please try another keyword.',
    viewDetail:(n:string)=>`View details for ${n}`, weighConfirm:'Weigh & confirm', fixedPerPiece:'Fixed price per piece',
    weighBeforeDelivery:'We will weigh it and confirm the final price before delivery', chooseUnit:(n:string)=>`Choose a unit for ${n}`,
    buyByPiece:'Buy by piece', notByPiece:'This item is not sold by piece yet', quantity:(n:string)=>`Quantity of ${n}`,
    decrease:(n:string)=>`Decrease quantity of ${n}`, increase:(n:string)=>`Increase quantity of ${n}`,
    enterQty:(n:string,u:string,kg:boolean)=>`Enter quantity of ${n} in ${u}${kg?', decimals such as 2.5 are allowed':''}`,
    exampleDecimal:'e.g. 2.5', soldOut:'Sold out', addWeigh:(q:string)=>`Add ${q} piece(s) · weigh & confirm`,
    total:(v:string)=>`Total ${v}`, inCart:(q:string,u:string)=>` · ${q} ${u} already in cart`,
    addToCart:(q:string,u:string)=>`Add ${q} ${u} to cart`,
    footerDesc:'A family orchard — 30 years of carefully selecting fruit, fresh every day, delivered on your chosen date.',
    call:(n:string)=>`Call ${n}`, messageZalo:'Message on Zalo', visitShop:'Visit the shop', address:'Address', openingHours:'Opening hours',
    delivery:'Delivery', policies:'Policies', policyNav:'Góc Quả policies', shopOwner:'Shop owner information',
    privacy:'Privacy', pricePolicy:'Pricing policy', paymentRefund:'Payment & refunds', returns:'Returns',
    complaints:'Complaints', map:'Map', directions:'Directions ↗', mapTitle:'Map to Góc Quả — 61 Vân Hồ 3, Hai Bà Trưng, Hanoi',
    openDirections:'Get directions to Góc Quả', mainNav:'Main navigation', home:'Home', orders:'Orders', accountShort:'Account',
    cartHas:(q:string)=>`Cart contains ${q} item(s)`, close:'Close', viewImage:(i:number,n:string)=>`View image ${i} of ${n}`,
    season:'Season', remaining:'In stock', fruitNoFixedTitle:'This item is sold by piece, but does not have a fixed price yet.',
    fruitNoFixedBody:'We will weigh the actual fruit and call or message you on Zalo to confirm the final price before delivery. For a quick answer, call ',
    or:' or ', fixedNoSplit:'Fixed price per piece — this part is not split from the order.', waitingWeigh:'Awaiting weighing/confirmation',
    yourAccount:'Your account', signedIn:(e:string)=>`Signed in as ${e}.`,
    accountIntro:'Sign in or create an account for faster ordering.', accountPaused:'Account features are temporarily unavailable.',
    authTabs:'Sign in or create an account', signIn:'Sign in', createAccount:'Create account',
    emailRegister:'Registration email', emailLogin:'Sign-in email', confirmPassword:'Confirm password',
    recipient:'Recipient name *', phone:'Phone number *', deliveryAddress:'Delivery address *',
    namePlaceholder:'e.g. Nguyen Van Anh', phonePlaceholder:'e.g. 0912345678', addressPlaceholder:'House number, street, ward, district, Hanoi…',
    processing:'Processing…', createAndSend:'Create account and send confirmation email', resendConfirm:'Resend confirmation email',
    saveProfile:'Save profile', signOut:'Sign out', yourCart:'Your cart', emptyCart:'Your cart is empty. Choose some fresh fruit.',
    fixedPart:'Fixed-price items', fruitPart:'By piece — weigh & confirm',
    fruitCartNote:'These items do not have a fixed price per piece yet. We will weigh the actual fruit and call or message you on Zalo to confirm the final price before delivery. Need a quick answer? ',
    noFixedWeigh:'No fixed price yet · weigh & confirm', removeFromCart:(n:string)=>`Remove ${n} from cart`, remove:'Remove from cart',
    decreaseShort:(n:string)=>`Decrease ${n}`, increaseShort:(n:string)=>`Increase ${n}`,
    enterKg:(n:string)=>`Enter kilograms of ${n}; decimals such as 2.5 are allowed`, waitingConfirm:'Awaiting confirmation', subtotal:'Subtotal',
    shippingFee:'Shipping fee', byAddress:'Calculated from address',
    shippingHint:' Enter your address at checkout to see the shipping fee and total.', checkout:'Checkout →', continueShopping:'Continue shopping',
    deliveryInfo:'Delivery information', requiredNote:'Fields marked * are required — your order is recorded as soon as you submit it.',
    orderSummary:'Order summary', fixedGoods:'Fixed-price subtotal', fruitNeedWeigh:'By piece — weigh & confirm',
    noFixedPrice:'no fixed price yet', fruitSection:'By-piece items', shopWeighConfirm:'Weigh & confirm',
    fruitCheckoutNote:'We will weigh the actual fruit and call or message you on Zalo to confirm the final price before delivery or payment for the by-piece items. Contact us: ',
    calculating:'Calculating…', enterAddressCalc:'Enter address to calculate', free:'Free', fixedPlusShip:'Fixed items + shipping',
    grandTotal:'Grand total', buyerName:'Buyer name *', desiredDate:'Preferred delivery date *', paymentMethod:'Payment method *',
    bankTransfer:'Bank transfer', sepayUnavailable:' — unavailable for by-piece items without a fixed price',
    sepayFruitNote:'This order includes by-piece items without a fixed price, so QR payment is not available yet. We need to weigh them and confirm the final price first. Please choose COD or bank transfer after we confirm.',
    noteOptional:'Note (optional)', notePlaceholder:'e.g. Deliver in the afternoon, call 30 minutes ahead…',
    items:(n:number)=>`${n} item(s)`, ship:'Shipping', calculatedByAddress:'calculated from address', codNote:'Pay on delivery',
    transferNote:'Bank transfer before delivery — we confirm after receiving payment', returnsLabel:'Returns:',
    consent1:'I have reviewed my cart and total, and I agree to Góc Quả’s ', consentLink:'pricing, payment, delivery, returns and privacy policies',
    consent2:'.', sendingOrder:'Sending order…', calculatingShip:'Calculating shipping…', enterAddressShip:'Enter address to calculate shipping',
    confirmOrder:'Confirm order', fixedPlusShipPrefix:'fixed items + shipping ', backToCart:'Back to cart',
    orderCreatedQr:'Order created — scan the QR code to pay', orderSuccess:'Order placed successfully!', yourOrderCode:'Your order code:',
    fixedPlusShipLabel:'Fixed items + shipping', totalAmount:'Total', callConfirm:'We will call to confirm before delivery.',
    zaloTitle:'Zalo message for the shop',
    zaloNote:'This order includes by-piece items without a fixed price. We have prepared a message so we can weigh and confirm quickly. Zalo does not let websites pre-fill the chat box, so use the button below: the message will be copied and Zalo will open; just paste and send it.',
    zaloAria:'Prepared Zalo message for the shop', copyOpenZalo:'Copy & open Zalo', copyOnly:'Copy message only',
    paymentReceived:'Payment received. Thank you!', qrAlt:(id:string)=>`Payment QR code for order ${id}`,
    transferContent:'Transfer description:', savingImage:'Saving image…', saveQr:'Save QR image', copyTransfer:'Copy transfer description',
    qrPhoneHint1:'On your phone, tap ', qrPhoneHint2:', then open your banking app and scan the QR code from the saved image.',
    qrExpired:'This QR code is no longer displayed. If you already transferred the money, we will still reconcile it using the code above; if not, please contact us for a new code.',
    waitingPayment:'Waiting for payment', remainingTime:'remaining', keepContent:(c:string)=>`Keep the description ${c} unchanged so payment can be confirmed automatically.`,
    continueShoppingFull:'Continue shopping',
    profileInvalid:'Please enter your name, a 10-digit phone number starting with 0, and your delivery address.',
    profileSaveError:'We could not save your profile. Please try again later.', profileSaved:'Profile saved.',
    accountPausedOrder:'Account features are temporarily unavailable. You can still place an order as usual.',
    emailPasswordInvalid:'Please enter your email and a password of at least 8 characters.', passwordMismatch:'The passwords do not match. Please check again.',
    signupProfileInvalid:'Please enter the recipient name, a 10-digit phone number starting with 0, and the delivery address.',
    alreadyRegistered:'This email already has an account, so no new confirmation email was sent. Please sign in, or tap “Resend confirmation email” if it has not been confirmed.',
    confirmationSent:'We sent a confirmation email to your inbox. Please also check Spam/Promotions, tap the confirmation link, then come back and sign in.',
    signupSuccess:'Account created and signed in successfully.', signinSuccess:'Signed in successfully.',
    enterResendEmail:'Please enter the email that needs a new confirmation message.',
    resendSent:'We requested another confirmation email. Please check your inbox and Spam/Promotions.',
    resendError:(e:string)=>`Could not resend the confirmation email: ${e}`, signedOut:'Signed out.',
    shippingCalcError:'Could not calculate the shipping fee.', qrDownloadError:'Could not download the QR image.', qrPaymentTitle:'Góc Quả payment QR code',
    qrShareText:(v:string,c:string)=>`Payment QR code for ${v} — description ${c}`, qrShareOpened:'QR image saving options opened.',
    qrDownloaded:'QR image downloaded to your device.', qrOpenedTab:'The QR image opened in a new tab — press and hold it to save it to your phone.',
    orderFailed:'Could not place the order.',
    shippingPolicy:'Free delivery within 5 km of the shop. Beyond 5 km, delivery costs 5,000 VND for each additional kilometre.',
    returnPolicy:'1-for-1 replacement if fruit is damaged or bruised on arrival (not applicable if the damage was not caused during delivery).',
    paymentSupport:'If payment fails, or you have transferred money but the website has not confirmed it, call or message 0398 431 529 on Zalo and send your order code so we can check.',
    distanceCalc:'Calculating distance and shipping fee…',
    distanceEstimate:(d:string,a:string,fee:string)=>`Estimated distance: ${d} km from ${a} — ${fee}`,
    freeShipping:'free shipping.', shippingFeeIs:(v:string)=>`shipping fee ${v}.`,
    copiedOpenZalo:'Message copied. Zalo is opening — paste it into the chat box and send it.',
    copied:'Message copied. Open Zalo, paste it into the chat box and send it to us.',
    copyFailed:'Automatic copying failed. Please press and hold or select the full message above to copy it, then paste it into Zalo.',
    language:'Language / Ngôn ngữ',
  },
} as const;

const PRODUCT_NAMES_EN: Record<string,string> = {
  'Xoài cát Hòa Lộc':'Hoa Loc mango', 'Cam sành':'Sanh orange', 'Dưa hấu ruột đỏ':'Red-flesh watermelon',
  'Bưởi da xanh':'Green-skin pomelo', 'Dâu tây Đà Lạt':'Da Lat strawberries',
};
const PRODUCT_DESCS_EN: Record<string,string> = {
  'Xoài cát chín cây, thơm ngọt, thịt vàng dày, ít xơ.':'Tree-ripened Hoa Loc mango, fragrant and sweet with thick golden flesh and little fibre.',
  'Cam sành mọng nước, chua ngọt cân bằng.':'Juicy Sanh oranges with a balanced sweet-and-tart flavour.',
  'Dưa hấu ruột đỏ, vỏ mỏng, ngọt mát.':'Red-flesh watermelon with a thin rind and sweet, refreshing taste.',
  'Bưởi da xanh ruột hồng, tép mọng, ngọt thanh.':'Green-skin pomelo with pink, juicy segments and a clean sweetness.',
  'Dâu tây Đà Lạt, đỏ mọng, chua ngọt.':'Da Lat strawberries, red and juicy with a sweet-and-tart flavour.',
};
const SEASONS_EN: Record<string,string> = { 'Xuân':'Spring', 'Hạ':'Summer', 'Thu':'Autumn', 'Đông':'Winter' };
const TAGS_EN: Record<string,string> = { 'Bán chạy':'Best seller', 'Mới':'New', 'Giảm giá':'Sale' };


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

function PasswordField({ label, value, onChange, autoComplete, lang }: { label: string; value: string; onChange: (value: string) => void; autoComplete: string; lang: Lang }) {
  const t = TEXT[lang];
  const [show, setShow] = useState(false);
  return <div className="field"><label>{label}</label><div className="password-field"><input type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={t.passwordPlaceholder} autoComplete={autoComplete} /><button type="button" onClick={() => setShow((v) => !v)} aria-label={`${show ? t.hide : t.show} ${label.toLowerCase()}`} title={`${show ? t.hide : t.show} ${t.password.toLowerCase()}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>{show ? <path d="M4 4l16 16"/> : null}</svg></button></div></div>;
}

export default function Shop({ initialProducts }: { initialProducts: Product[] }) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [lang, setLang] = useState<Lang>('vi');
  const t = TEXT[lang];
  const unitLabel = (unit: string) => lang === 'en' ? (unit === 'quả' ? 'piece' : unit === 'hộp 500g' ? '500g box' : unit) : unit;
  const productName = (name: string) => lang === 'en' ? (PRODUCT_NAMES_EN[name] || name) : name;
  const productDesc = (desc: string) => lang === 'en' ? (PRODUCT_DESCS_EN[desc] || desc) : desc;
  const seasonLabel = (season: string) => lang === 'en' ? (SEASONS_EN[season] || season) : season;
  const tagLabel = (tag: string) => lang === 'en' ? (TAGS_EN[tag] || tag) : tag;
  const changeLang = (next: Lang) => { setLang(next); try { localStorage.setItem('goc-qua-lang', next); } catch {} document.documentElement.lang = next; };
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
  const [lastCustomerName, setLastCustomerName] = useState('');
  const [orderHistory, setOrderHistory] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/products').then((r) => r.json()).then((d) => { setProducts(d.products || []); setLoading(false); })
      .catch(() => setLoading(false));
    try { const savedLang = localStorage.getItem('goc-qua-lang'); if (savedLang === 'en' || savedLang === 'vi') { setLang(savedLang); document.documentElement.lang = savedLang; } } catch {}
    try { setCart(JSON.parse(localStorage.getItem('ve-cart') || '{}')); } catch {}
    try { setLastCustomerName(localStorage.getItem('goc-qua-last-customer-name') || ''); } catch {}
    try { const h=JSON.parse(localStorage.getItem('goc-qua-order-history:v1')||'[]'); if(Array.isArray(h)) setOrderHistory(h); } catch {}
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
        const { data: ownOrders } = await supabase.from('orders').select('id,created_at,delivery_date,items,total,payment_method,payment_status,status').eq('customer_id', data.user.id).order('created_at',{ascending:false}).limit(50);
        if (alive && ownOrders) setOrderHistory((local)=>{const map=new Map<string,any>(); [...ownOrders,...local].forEach((o:any)=>{if(o?.id&&!map.has(o.id))map.set(o.id,o)}); return [...map.values()].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));});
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
        if (!res.ok || !d.quote) throw new Error(d.error || TEXT[lang].shippingCalcError);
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
  }, [checkoutOpen, form.address, lang]);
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
      setProfileMsg(t.profileInvalid);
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
      setProfileMsg(error ? t.profileSaveError : t.profileSaved);
    } else {
      setProfileMsg(t.profileSaved);
    }
  }
  async function signInOrUp(mode: 'in' | 'up') {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setProfileMsg(t.accountPausedOrder); return; }
    if (!authEmail.trim() || authPassword.length < 8) { setProfileMsg(t.emailPasswordInvalid); return; }
    if (mode === 'up' && authPassword !== authConfirmPassword) { setProfileMsg(t.passwordMismatch); return; }
    const nextProfile = { customerName: profile.customerName.trim(), phone: profile.phone.trim(), address: profile.address.trim() };
    if (mode === 'up' && (!nextProfile.customerName || !/^0\d{8,9}$/.test(nextProfile.phone) || !nextProfile.address)) { setProfileMsg(t.signupProfileInvalid); return; }
    setAuthBusy(true);
    try {
      const result = mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword })
        : await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword, options: { emailRedirectTo: `${window.location.origin}/`, data: nextProfile } });
      if (result.error) throw result.error;
      setAuthPassword(''); setAuthConfirmPassword('');
      const alreadyRegistered = mode === 'up' && result.data.user && Array.isArray(result.data.user.identities) && result.data.user.identities.length === 0;
      setProfileMsg(alreadyRegistered
        ? t.alreadyRegistered
        : mode === 'up' && !result.data.session
          ? t.confirmationSent
          : mode === 'up'
            ? t.signupSuccess
            : t.signinSuccess);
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
    if (!supabase) { setProfileMsg(t.accountPausedOrder); return; }
    if (!authEmail.trim()) { setProfileMsg(t.enterResendEmail); return; }
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: authEmail.trim(), options: { emailRedirectTo: `${window.location.origin}/` } });
      if (error) throw error;
      setProfileMsg(t.resendSent);
    } catch (e) { setProfileMsg(t.resendError((e as Error).message)); }
    finally { setAuthBusy(false); }
  }
  async function signOut() {
    const supabase = createSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    setAuthUser(null);
    setProfileMsg(t.signedOut);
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
      if (!res.ok) throw new Error(t.qrDownloadError);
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
          title: t.qrPaymentTitle,
          text: t.qrShareText(formatVND(success.payment.amount), success.payment.paymentCode),
        });
        setQrSaveMsg(t.qrShareOpened);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setQrSaveMsg(t.qrDownloaded);
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setQrSaveMsg('');
      } else {
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');
        setQrSaveMsg(t.qrOpenedTab);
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
      if (!res.ok) throw new Error(d.error || t.orderFailed);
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
      localStorage.setItem('goc-qua-last-customer-name', nextProfile.customerName);
      setLastCustomerName(nextProfile.customerName);
      const historyItem={id:d.order.id,created_at:new Date().toISOString(),delivery_date:d.order.deliveryDate,items:d.order.items||[],total:d.order.total,payment_method:d.order.paymentMethod,payment_status:d.order.paymentStatus||'Chưa thanh toán',status:d.order.status||'Mới'};
      setOrderHistory((old)=>{const next=[historyItem,...old.filter((o:any)=>o.id!==historyItem.id)].slice(0,50); localStorage.setItem('goc-qua-order-history:v1',JSON.stringify(next)); return next;});
      setProfile(nextProfile);
      setQrSaveMsg(''); setZaloMsg('');
      setNowMs(Date.now());
      setCart({}); setCheckoutOpen(false); setCartOpen(false);
    } catch (err) { setError((err as Error).message); } finally { setSubmitting(false); }
  }
  function buildZaloMessage() {
    if (!success?.fruitItems?.length) return '';
    const en = lang === 'en';
    const lines = [
      en ? `Hello Góc Quả, I just placed order ${success.id} on the website.` : `Chào Góc Quả, mình vừa đặt đơn ${success.id} trên web.`,
      success.customerName ? `${en ? 'Name' : 'Tên'}: ${success.customerName}` : '',
      success.phone ? `${en ? 'Phone' : 'SĐT'}: ${success.phone}` : '',
      success.address ? `${en ? 'Delivery address' : 'Địa chỉ giao'}: ${success.address}` : '',
      success.deliveryDate ? `${en ? 'Preferred delivery date' : 'Ngày giao mong muốn'}: ${success.deliveryDate}` : '',
      '',
      en ? 'By-piece items to weigh and confirm the final price:' : 'Phần theo quả cần shop cân và xác nhận tiền cuối:',
      ...success.fruitItems.map((i) => `- ${productName(i.name)} × ${formatQty(i.qty)} ${unitLabel(i.unit)}`),
    ];
    if (success.regularItems?.length) {
      lines.push('', en ? 'Fixed-price items:' : 'Phần giá đã chốt:', ...success.regularItems.map((i) => `- ${productName(i.name)} × ${formatQty(i.qty)} ${unitLabel(i.unit)}: ${formatVND(i.total)}`));
    }
    lines.push(
      '',
      en ? `Fixed items + current shipping: ${formatVND(success.total)}` : `Phần đã chốt + ship hiện tại: ${formatVND(success.total)}`,
      en ? 'Please weigh the by-piece items and confirm the final total before delivery. Thank you!' : 'Shop cân phần theo quả rồi xác nhận giúp mình tổng tiền cuối trước khi giao nhé. Cảm ơn shop!',
    );
    return lines.filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '').join('\n');
  }
  async function copyZaloMessage(openZalo = false) {
    const text = buildZaloMessage();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setZaloMsg(openZalo ? t.copiedOpenZalo : t.copied);
    } catch {
      setZaloMsg(t.copyFailed);
    }
    if (openZalo) window.open(SHOP_INFO.zaloHref, '_blank', 'noopener,noreferrer');
  }
  const today = new Date().toISOString().slice(0, 10);
  const detailMaxQty = detail ? (detailUnit === 'quả' ? 99 : Math.max(minQty(detailUnit), detail.stock)) : 1;
  const detailQtyNumber = Math.min(detailMaxQty, Math.max(minQty(detailUnit || 'kg'), Number.isFinite(parseQty(detailQty)) ? roundQty(detailUnit || 'kg', parseQty(detailQty)) : 1));

  return (
    <div>
      <header className="brand-head"><div className="container brand-head-in">
        <div className="lang-toggle" role="group" aria-label={t.language}>
          <button type="button" className={lang === 'vi' ? 'active' : ''} aria-pressed={lang === 'vi'} onClick={() => changeLang('vi')}>VI</button>
          <button type="button" className={lang === 'en' ? 'active' : ''} aria-pressed={lang === 'en'} onClick={() => changeLang('en')}>EN</button>
        </div>
        <div className="wordmark-row">
          <Sprig />
          <a className="wordmark serif" href="/">Góc Quả</a>
          <Sprig flip />
        </div>
        <button type="button" className="icon-btn brand-account" onClick={() => setAccountOpen(true)} aria-label={t.account}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1.2-3.2 3.8-5 7-5s5.8 1.8 7 5" /></svg></button>
        <button ref={headerCartRef} type="button" className={`icon-btn brand-cart${cartPulse ? ' cart-pulse' : ''}`} onClick={() => setCartOpen(true)} aria-label={t.cart}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4h2l2.4 12.2A2 2 0 0 0 9.4 18h7.9a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="21" r="1.4" /><circle cx="18" cy="21" r="1.4" /></svg>{cartCount > 0 && <span className="cart-count">{formatQty(cartCount)}</span>}</button>
      </div></header>

      <main className="container">
        <h1 className="sr-only">{t.seasonalFruit}</h1>
        <div className="search-pill">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.searchPlaceholder} aria-label={t.searchFruit} />
        </div>
        <aside className="note" aria-label={t.thanksLabel}><p>{t.thanks1(lastCustomerName || (authUser ? profile.customerName.trim() : ''))}<br />{t.thanks2}</p></aside>
        <p className="tagline">{t.tagline}</p>
        {loading ? <p>{t.loading}</p> : filtered.length === 0 ? <p>{t.noResults}</p> : (
          <div className="grid" id="san-pham">{filtered.map((p) => {
            const sel = chosenUnit(p);
            const qty = qtyFor(p, sel);
            const inCartQty = cart[cartKey(p.id, sel)] || 0;
            const lineTotal = unitPrice(p, sel) * qty;
            const img = p.images?.[0] || p.image;
            return (
            <article className="card" key={p.id}>
              <button type="button" className="card-img" onClick={() => { if (p.stock !== 0) openDetail(p); }} disabled={p.stock === 0} aria-label={t.viewDetail(productName(p.name))}>
                {img ? <img src={optimizeUrl(img, 600)} alt={productName(p.name)} loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  : <span className="img-ph"><span>{productName(p.name)}</span></span>}
              </button>
              <div className="card-body">
                <h3>{productName(p.name)}</h3>
                <div className="price-row"><span className="price">{sel === 'quả' && !p.pricePerFruit ? t.weighConfirm : formatVND(unitPrice(p, sel))}</span></div>
                {sel === 'quả' && p.pricePerFruit ? <div className="meta">{t.fixedPerPiece}</div> : sel === 'quả' ? <div className="meta">{t.weighBeforeDelivery}</div> : null}
                <div className="unit-pills" role="group" aria-label={t.chooseUnit(productName(p.name))}>
                  <button type="button" className={sel === p.unit ? 'pill-unit active' : 'pill-unit'} aria-pressed={sel === p.unit} onClick={() => setSelUnit((s) => ({ ...s, [p.id]: p.unit }))} >{unitLabel(p.unit)}</button>
                  <button type="button" className={sel === 'quả' ? 'pill-unit active' : 'pill-unit'} aria-pressed={sel === 'quả'} disabled={!canSellByFruit(p)} title={canSellByFruit(p) ? t.buyByPiece : t.notByPiece} onClick={() => setSelUnit((s) => ({ ...s, [p.id]: 'quả' }))}>{unitLabel('quả')}</button>
                </div>
                <div className="card-qty" aria-label={t.quantity(productName(p.name))}>
                  <button type="button" onClick={() => setCardQuantity(p, sel, qty - qtyStep(sel))} disabled={p.stock === 0 || qty <= minQty(sel)} aria-label={t.decrease(productName(p.name))}>−</button>
                  <label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={cardQty[cartKey(p.id, sel)] ?? '1'}
                      disabled={p.stock === 0}
                      aria-label={t.enterQty(productName(p.name), unitLabel(sel), isKg(sel))}
                      placeholder={isKg(sel) ? t.exampleDecimal : undefined}
                      onChange={(e) => setCardQuantityText(p, sel, e.target.value)}
                      onBlur={() => setCardQuantity(p, sel, qty)}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <span>{unitLabel(sel)}</span>
                  </label>
                  <button type="button" onClick={() => setCardQuantity(p, sel, qty + qtyStep(sel))} disabled={p.stock === 0 || qty >= maxQtyFor(p, sel)} aria-label={t.increase(productName(p.name))}>＋</button>
                </div>
                <div className="card-total" aria-live="polite">
                  {p.stock === 0 ? t.soldOut : sel === 'quả' && !p.pricePerFruit ? t.addWeigh(formatQty(qty)) : t.total(formatVND(lineTotal))}
                  {inCartQty > 0 ? <span>{t.inCart(formatQty(inCartQty), unitLabel(sel))}</span> : null}
                </div>
                <button type="button" className="btn card-add" onClick={(e) => addFromCard(p, e)} disabled={p.stock === 0}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 12.2A2 2 0 0 0 9.4 18h7.9a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="21" r="1.4" /><circle cx="18" cy="21" r="1.4" /></svg> {p.stock === 0 ? t.soldOut : t.addToCart(formatQty(qty), unitLabel(sel))}</button>
              </div>
            </article>
            );
          })}</div>
        )}
      </main>

      <footer className="footer"><div className="container footer-grid">
        <section className="footer-brand">
          <b className="serif">Góc Quả</b>
          <p>{t.footerDesc}</p>
          <div className="footer-actions">
            <a className="footer-call" href={SHOP_INFO.phoneHref}>{t.call(SHOP_INFO.phoneDisplay)}</a>
            <a className="footer-zalo" href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">{t.messageZalo}</a>
          </div>
        </section>
        <section className="footer-block">
          <h2>{t.visitShop}</h2>
          <p><span>{t.address}</span><b>{SHOP_INFO.address}</b></p>
          <p><span>{t.openingHours}</span><b>{SHOP_INFO.openingHours}</b></p>
          <p><span>{t.delivery}</span>{t.shippingPolicy}</p>
        </section>
        <section className="footer-block">
          <h2>{t.policies}</h2>
          <nav className="footer-policy" aria-label={t.policyNav}>
            <a href="/chinh-sach#thong-tin-chu-shop">{t.shopOwner}</a>
            <a href="/chinh-sach#bao-mat">{t.privacy}</a>
            <a href="/chinh-sach#gia">{t.pricePolicy}</a>
            <a href="/chinh-sach#thanh-toan">{t.paymentRefund}</a>
            <a href="/chinh-sach#giao-hang">{t.delivery}</a>
            <a href="/chinh-sach#doi-tra">{t.returns}</a>
            <a href="/chinh-sach#khieu-nai">{t.complaints}</a>
          </nav>
          <p className="footer-note">{t.returnPolicy}</p>
        </section>
        <section className="footer-map">
          <div className="footer-map-head"><h2>{t.map}</h2><a href={`https://www.google.com/maps/dir/?api=1&destination=${SHOP_INFO.latitude},${SHOP_INFO.longitude}`} target="_blank" rel="noreferrer">{t.directions}</a></div>
          <iframe title={t.mapTitle} src={`https://www.google.com/maps?q=${SHOP_INFO.latitude},${SHOP_INFO.longitude}&z=17&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
          <a className="footer-directions" href={`https://www.google.com/maps/dir/?api=1&destination=${SHOP_INFO.latitude},${SHOP_INFO.longitude}`} target="_blank" rel="noreferrer">{t.openDirections}</a>
        </section>
      </div></footer>

      <nav className="bottomnav" aria-label={t.mainNav}>
        <a href="/" className="active" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" /></svg><span>{t.home}</span></a>
        <button ref={bottomCartRef} type="button" className={cartPulse ? 'cart-pulse' : undefined} onClick={() => setCartOpen(true)} aria-label={t.cart}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="12" height="17" rx="2" /><path d="M9 4.5a3 3 0 0 1 6 0" /><path d="M9 11h6M9 15h4" /></svg><span>{t.orders}</span>{cartCount > 0 && <span className="cart-count">{formatQty(cartCount)}</span>}</button>
        <button type="button" onClick={() => setAccountOpen(true)} aria-label={t.account}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1.2-3.2 3.8-5 7-5s5.8 1.8 7 5" /></svg><span>{t.accountShort}</span></button>
      </nav>

      {flyBadge ? <div key={flyBadge.id} className="cart-fly-badge" style={{ left: flyBadge.x, top: flyBadge.y }} aria-hidden="true">+{formatQty(flyBadge.qty)}</div> : null}
      <span className="sr-only" role="status" aria-live="polite">{cartCount > 0 ? t.cartHas(formatQty(cartCount)) : ''}</span>

      {detail && (
        <div className="modal" role="dialog" aria-label={detail.name}><div className="overlay" onClick={() => setDetail(null)} />
          <div className="modal-card">
            <button className="btn btn-ghost btn-sm" style={{ float: 'right' }} onClick={() => setDetail(null)}>{t.close}</button>
            {(() => { const dImgs = (detail.images?.length ? detail.images : detail.image ? [detail.image] : []); return dImgs.length ? (<div>
              {dImgs.length > 0 && !detailImgFailed ? <img className="modal-img" src={optimizeUrl(dImgs[Math.min(detailImg, dImgs.length - 1)], 800)} alt={productName(detail.name)} onError={() => setDetailImgFailed(true)} /> : <div className="img-ph big"><span className="ph-emoji" role="img" aria-label={productName(detail.name)}>{detail.emoji || '🍎'}</span></div>}
              {dImgs.length > 1 && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>{dImgs.map((u, i) => (
                <button key={i} type="button" onClick={() => setDetailImg(i)} aria-label={t.viewImage(i + 1, productName(detail.name))} aria-pressed={i === detailImg} style={{ width: 64, height: 64, padding: 0, borderRadius: 10, overflow: 'hidden', cursor: 'pointer', border: i === detailImg ? '2px solid var(--gold)' : '2px solid transparent', opacity: i === detailImg ? 1 : 0.7 }}><img src={optimizeUrl(u, 200)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></button>
              ))}</div>}
            </div>) : (<div className="img-ph big"><span className="ph-emoji" role="img" aria-label={productName(detail.name)}>{detail.emoji || '🍎'}</span></div>); })()}
            <h2 className="serif" style={{ margin: '10px 0 4px' }}>{productName(detail.name)}</h2>
            {detail.tag && <div><span className="badge" style={{ position: 'static', display: 'inline-block', marginBottom: 8 }}>{tagLabel(detail.tag)}</span></div>}
            <p className="meta">{detail.origin} · {t.season} {seasonLabel(detail.season)} · ★ {detail.rating} · {t.remaining} {detail.stock} {unitLabel(detail.unit)}</p>
            <p>{productDesc(detail.desc)}</p>
            <p className="price">{detailUnit === 'quả' && !detail.pricePerFruit ? t.weighConfirm : <>{formatVND(unitPrice(detail, detailUnit))} <span className="per">/{unitLabel(detailUnit)}</span></>} {detail.oldPrice && detailUnit === detail.unit ? <span className="old">{formatVND(detail.oldPrice)}</span> : null}</p>
            <div className="unit-pills" role="group" aria-label={t.chooseUnit(productName(detail.name))}>
              <button type="button" className={detailUnit === detail.unit ? 'pill-unit active' : 'pill-unit'} aria-pressed={detailUnit === detail.unit} onClick={() => { setDetailUnit(detail.unit); setDetailQty('1'); }}>{unitLabel(detail.unit)}</button>
              <button type="button" className={detailUnit === 'quả' ? 'pill-unit active' : 'pill-unit'} aria-pressed={detailUnit === 'quả'} disabled={!canSellByFruit(detail)} title={canSellByFruit(detail) ? t.buyByPiece : t.notByPiece} onClick={() => { setDetailUnit('quả'); setDetailQty('1'); }}>{unitLabel('quả')}</button>
            </div>
            {detailUnit === 'quả' && !detail.pricePerFruit ? (
              <div className="fruit-confirm-note">
                <b>{t.fruitNoFixedTitle}</b><br />
                {t.fruitNoFixedBody}<a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a>{t.or}<a href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">{t.messageZalo}</a>.
              </div>
            ) : detailUnit === 'quả' && detail.pricePerFruit ? <p className="meta">{t.fixedNoSplit}</p> : null}
            <div className="qty"><button type="button" onClick={() => setDetailQty(String(Math.max(minQty(detailUnit), roundQty(detailUnit, detailQtyNumber - qtyStep(detailUnit)))))}>−</button><label className="qty-input"><input type="text" inputMode="decimal" value={detailQty} aria-label={t.enterQty(productName(detail.name), unitLabel(detailUnit), isKg(detailUnit))} onChange={(e) => { if (/^[0-9]*([.,][0-9]{0,2})?$/.test(e.target.value)) setDetailQty(e.target.value); }} onBlur={() => setDetailQty(String(detailQtyNumber))} onFocus={(e) => e.currentTarget.select()} /><span>{unitLabel(detailUnit)}</span></label><button type="button" onClick={() => setDetailQty(String(Math.min(detailMaxQty, roundQty(detailUnit, detailQtyNumber + qtyStep(detailUnit)))))}>＋</button>
              <span style={{ marginLeft: 'auto', fontWeight: 800 }}>{detailUnit === 'quả' && !detail.pricePerFruit ? t.waitingWeigh : formatVND(unitPrice(detail, detailUnit) * detailQtyNumber)}</span></div>
            <button className="btn" style={{ width: '100%', marginTop: 16 }} onClick={(e) => { add(detail.id, detailUnit, detailQtyNumber); setDetail(null); window.setTimeout(() => flyToCart(detail, detailQtyNumber, e.currentTarget.closest('.modal-card') as HTMLElement | null), 30); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 12.2A2 2 0 0 0 9.4 18h7.9a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="21" r="1.4" /><circle cx="18" cy="21" r="1.4" /></svg> {t.addToCart(formatQty(detailQtyNumber), unitLabel(detailUnit))}</button>
          </div>
        </div>
      )}

      {accountOpen && (
        <div className="modal" role="dialog" aria-modal="true" aria-label={t.yourAccount}><div className="overlay" onClick={() => setAccountOpen(false)} />
          <div className="modal-card account-card">
            <button className="btn btn-ghost btn-sm" style={{ float: 'right' }} onClick={() => setAccountOpen(false)}>{t.close}</button>
            <h2 className="serif" style={{ marginTop: 0 }}>{t.yourAccount}</h2>
            <p className="meta">{authUser ? t.signedIn(authUser.email || '') : supabaseConfigured() ? t.accountIntro : t.accountPaused}</p>
            {!authUser && supabaseConfigured() ? <>
              <div className="auth-tabs" role="tablist" aria-label={t.authTabs}>
                <button type="button" role="tab" aria-selected={authMode === 'in'} className={authMode === 'in' ? 'active' : ''} onClick={() => { setAuthMode('in'); setProfileMsg(''); }}>{t.signIn}</button>
                <button type="button" role="tab" aria-selected={authMode === 'up'} className={authMode === 'up' ? 'active' : ''} onClick={() => { setAuthMode('up'); setProfileMsg(''); }}>{t.createAccount}</button>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); signInOrUp(authMode); }}>
                <div className="field"><label>{authMode === 'up' ? t.emailRegister : t.emailLogin}</label><input type="email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="ban@example.com" autoComplete="email" required /></div>
                <PasswordField lang={lang} label={t.password} value={authPassword} onChange={setAuthPassword} autoComplete={authMode === 'up' ? 'new-password' : 'current-password'} />
                {authMode === 'up' ? <PasswordField lang={lang} label={t.confirmPassword} value={authConfirmPassword} onChange={setAuthConfirmPassword} autoComplete="new-password" /> : null}
                {authMode === 'up' ? <>
                  <div className="field"><label>{t.recipient}</label><input value={profile.customerName} onChange={(e) => setProfile({ ...profile, customerName: e.target.value })} placeholder={t.namePlaceholder} autoComplete="name" required /></div>
                  <div className="field"><label>{t.phone}</label><input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} placeholder={t.phonePlaceholder} inputMode="tel" autoComplete="tel" required /></div>
                  <div className="field"><label>{t.deliveryAddress}</label><textarea value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} placeholder={t.addressPlaceholder} autoComplete="street-address" rows={3} required /></div>
                </> : null}
                <button type="submit" className="btn" style={{ width: '100%', marginBottom: 10 }} disabled={authBusy}>{authBusy ? t.processing : authMode === 'up' ? t.createAndSend : t.signIn}</button>
              </form>
              {authMode === 'up' ? <button type="button" className="btn btn-ghost" style={{ width: '100%', marginBottom: 14 }} disabled={authBusy} onClick={resendConfirmation}>{t.resendConfirm}</button> : null}
            </> : null}
            {authUser ? <>
              <div className="field"><label>{t.recipient}</label><input value={profile.customerName} onChange={(e) => setProfile({ ...profile, customerName: e.target.value })} placeholder={t.namePlaceholder} autoComplete="name" /></div>
              <div className="field"><label>{t.phone}</label><input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} placeholder={t.phonePlaceholder} inputMode="tel" autoComplete="tel" /></div>
              <div className="field"><label>{t.deliveryAddress}</label><textarea value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} placeholder={t.addressPlaceholder} autoComplete="street-address" rows={3} /></div>
              <button type="button" className="btn" style={{ width: '100%', marginTop: 10 }} onClick={saveProfile}>{t.saveProfile}</button>
              <button type="button" className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={signOut}>{t.signOut}</button>
            </> : null}
            <div style={{marginTop:18}}>
              <h3 className="serif" style={{margin:'0 0 8px'}}>{lang==='en'?'Your order history':'Lịch sử mua hàng của bạn'}</h3>
              {orderHistory.length===0 ? <p className="meta">{lang==='en'?'No orders yet.':'Bạn chưa có đơn hàng nào.'}</p> : orderHistory.map((o:any)=><div key={o.id} style={{border:'1px solid var(--line)',borderRadius:12,padding:12,marginBottom:10,background:'#fffdf7'}}>
                <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}><b>{o.id}</b><b>{formatVND(Number(o.total||0))}</b></div>
                <p className="meta" style={{margin:'4px 0'}}>{o.created_at?new Date(o.created_at).toLocaleDateString(lang==='en'?'en-GB':'vi-VN'):''}{o.delivery_date?` · ${lang==='en'?'Delivery':'Giao'} ${o.delivery_date}`:''} · {o.status||''} · {o.payment_status||''}</p>
                <p className="meta" style={{margin:0}}>{(o.items||[]).map((i:any)=>`${productName(i.name||'')} × ${formatQty(Number(i.qty||0))} ${unitLabel(i.unit||'')}`).join(', ')}</p>
              </div>)}
            </div>
            {profileMsg ? <p className="meta" role="status" aria-live="polite" style={{ color: '#2e7d32', fontWeight: 700 }}>{profileMsg}</p> : null}
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="drawer"><div className="overlay" onClick={() => setCartOpen(false)} />
          <aside className="panel" aria-label={t.yourCart}>
            <h2 className="serif">{t.yourCart}</h2>
            {cartItems.length === 0 ? <p>{t.emptyCart}</p> : <>
              {[
                { title: t.fixedPart, items: regularCartItems, total: regularSubtotal, fruit: false },
                { title: t.fruitPart, items: fruitCartItems, total: fruitEstimatedTotal, fruit: true },
              ].filter((group) => group.items.length > 0).map((group) => (
                <section key={group.title} className={group.fruit ? 'cart-group fruit' : 'cart-group'}>
                  <div className="cart-group-head"><b>{group.title}</b><b>{group.fruit ? t.waitingWeigh : formatVND(group.total)}</b></div>
                  {group.fruit && <p className="meta">{t.fruitCartNote}<a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a> · <a href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">{t.messageZalo}</a>.</p>}
                  {group.items.map(({ p, qty, unit, price, key }) => {
                    const thumb = p.images?.[0] || p.image;
                    return (
                    <div className="line-item" key={key}>
                      {thumb ? <img className="thumb" src={optimizeUrl(thumb, 200)} alt={productName(p.name)} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                        : <span className="thumb-ph">{productName(p.name).charAt(0)}</span>}
                      <div className="line-item-info"><b>{productName(p.name)}</b><br /><span className="meta">{unit === 'quả' && !price ? t.noFixedWeigh : `${formatVND(price)} /${unitLabel(unit)}`}</span></div><button type="button" className="icon-remove" onClick={() => setQty(key, 0)} aria-label={t.removeFromCart(productName(p.name))} title={t.remove}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
                      <div className="qty cart-qty"><button type="button" onClick={() => setQty(key, qty - qtyStep(unit))} aria-label={t.decreaseShort(productName(p.name))}>−</button>{isKg(unit) ? <label className="qty-input"><input type="text" inputMode="decimal" defaultValue={formatQty(qty)} key={qty} aria-label={t.enterKg(productName(p.name))} onBlur={(e) => { const next = parseQty(e.target.value); if (Number.isFinite(next) && next > 0) setQty(key, Math.min(p.stock, next)); else e.target.value = formatQty(qty); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onFocus={(e) => e.currentTarget.select()} /><span>{unitLabel(unit)}</span></label> : <b>{formatQty(qty)} {unitLabel(unit)}</b>}<button type="button" onClick={() => setQty(key, Math.min(unit === 'quả' ? 99 : p.stock, qty + qtyStep(unit)))} aria-label={t.increaseShort(productName(p.name))}>＋</button></div>
                      <b className="line-item-total">{unit === 'quả' && !price ? t.waitingConfirm : formatVND(price * qty)}</b>
                    </div>
                    );
                  })}
                </section>
              ))}
              <div className="total-row"><span>{hasFruitItems ? t.fixedPart : t.subtotal}</span><b>{formatVND(subtotal)}</b></div>
              <div className="total-row"><span>{t.shippingFee}</span><b>{t.byAddress}</b></div>
              <p className="meta">{t.shippingPolicy}{t.shippingHint}</p>
              <button className="btn" style={{ width: '100%', marginTop: 14 }} onClick={() => { setCartOpen(false); setCheckoutOpen(true); }}>{t.checkout}</button>
            </>}
            <button className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={() => setCartOpen(false)}>{t.continueShopping}</button>
          </aside>
        </div>
      )}

      {checkoutOpen && (
        <div className="modal"><div className="overlay" onClick={() => setCheckoutOpen(false)} />
          <div className="modal-card">
            <h2 className="serif" style={{ marginTop: 0 }}>{t.deliveryInfo}</h2>
            <p className="meta">{t.requiredNote}</p>
            <div className="order-summary" aria-label={t.orderSummary}>
              {regularCartItems.length > 0 && <>
                <div className="summary-group-title">{t.fixedPart}</div>
                {regularCartItems.map(({ p, qty, unit, price, key }) => (
                  <div className="total-row" key={key}><span>{productName(p.name)} × {formatQty(qty)} {unitLabel(unit)}</span><b>{formatVND(price * qty)}</b></div>
                ))}
                <div className="total-row"><span>{t.fixedGoods}</span><b>{formatVND(regularSubtotal)}</b></div>
              </>}
              {fruitCartItems.length > 0 && <>
                <div className="summary-group-title fruit">{t.fruitNeedWeigh}</div>
                {fruitCartItems.map(({ p, qty, unit, price, key }) => (
                  <div className="total-row" key={key}><span>{productName(p.name)} × {formatQty(qty)} {unitLabel(unit)} · {t.noFixedPrice}</span><b>{t.waitingWeigh}</b></div>
                ))}
                <div className="total-row"><span>{t.fruitSection}</span><b>{t.shopWeighConfirm}</b></div>
                <p className="fruit-confirm-note">{t.fruitCheckoutNote}<a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a> · <a href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">{t.messageZalo}</a>.</p>
              </>}
              <div className="total-row"><span>{hasFruitItems ? t.fixedGoods : t.subtotal}</span><b>{formatVND(subtotal)}</b></div>
              <div className="total-row"><span>{t.shippingFee}{quoteForAddress ? ` (${quoteForAddress.distanceKm.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN')}km)` : ''}</span><b>{shippingLoading ? t.calculating : ship === null ? t.enterAddressCalc : ship === 0 ? t.free : formatVND(ship)}</b></div>
              <div className="total-row big"><span>{hasFruitItems ? t.fixedPlusShip : t.grandTotal}</span><span>{ship === null ? `${formatVND(subtotal)} + ${t.ship.toLowerCase()}` : formatVND(subtotal + ship)}</span></div>
            </div>
            {error && <div className="err">{error}</div>}
            <form onSubmit={submitOrder}>
              <div className="field"><label>{t.buyerName}</label><input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder={t.namePlaceholder} autoComplete="name" required /></div>
              <div className="field"><label>{t.phone}</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={t.phonePlaceholder} inputMode="tel" autoComplete="tel" required /></div>
              <div className="field"><label>{t.deliveryAddress}</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder={t.addressPlaceholder} autoComplete="street-address" required />
                <p className="meta" role="status" aria-live="polite" style={{ marginTop: 6 }}>
                  {shippingLoading
                    ? t.distanceCalc
                    : shippingError
                      ? shippingError
                      : quoteForAddress
                        ? t.distanceEstimate(quoteForAddress.distanceKm.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN'), SHOP_INFO.address, quoteForAddress.shippingFee === 0 ? t.freeShipping : t.shippingFeeIs(formatVND(quoteForAddress.shippingFee)))
                        : t.shippingPolicy}
                </p>
              </div>
              <div className="field"><label>{t.desiredDate}</label><input type="date" lang={lang} min={today} value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} required /></div>
              <div className="field"><label>{t.paymentMethod}</label><select value={hasFruitItems && form.paymentMethod === 'SePay QR' ? 'COD' : form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as typeof form.paymentMethod })}><option value="COD">COD</option><option value="Chuyển khoản">{t.bankTransfer}</option><option disabled={hasFruitItems}>SePay QR{hasFruitItems ? t.sepayUnavailable : ''}</option></select>{hasFruitItems && <p className="meta" style={{ marginTop: 6 }}>{t.sepayFruitNote}</p>}</div>
              <div className="field"><label>{t.noteOptional}</label><textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder={t.notePlaceholder} /></div>
              <p className="meta">{t.items(cartCount)} · {t.ship} {ship === null ? t.calculatedByAddress : ship === 0 ? t.free.toLowerCase() : formatVND(ship)} · {form.paymentMethod === 'COD' ? t.codNote : t.transferNote}</p>
              <p className="meta">{t.returnsLabel} {t.returnPolicy}<br />{t.paymentSupport}</p>
              <label className="consent"><input type="checkbox" checked={policyAccepted} onChange={(e) => setPolicyAccepted(e.target.checked)} required /><span>{t.consent1}<a href="/chinh-sach" target="_blank" rel="noreferrer">{t.consentLink}</a>{t.consent2}</span></label>
              <button className="btn" style={{ width: '100%' }} disabled={submitting || shippingLoading || !quoteForAddress || !policyAccepted}>{submitting ? t.sendingOrder : shippingLoading ? t.calculatingShip : !quoteForAddress ? t.enterAddressShip : `${t.confirmOrder} — ${hasFruitItems ? t.fixedPlusShipPrefix : ''}${formatVND(subtotal + (ship || 0))}`}</button>
              <button type="button" className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={() => setCheckoutOpen(false)}>{t.backToCart}</button>
            </form>
          </div>
        </div>
      )}

      {success && (
        <div className="modal"><div className="overlay" onClick={() => setSuccess(null)} />
          <div className="modal-card"><div className="ok-box">
            <div className="ok-mark">✓</div>
            <h2 className="serif">{success.payment && !success.paid ? t.orderCreatedQr : t.orderSuccess}</h2>
            <p>{t.yourOrderCode} <b>{success.id}</b><br />{success.fruitItems?.length ? t.fixedPlusShipLabel : t.totalAmount}: <b>{formatVND(success.total)}</b><br />{t.callConfirm}</p>
            {(success.regularItems?.length || success.fruitItems?.length) ? (
              <div className="order-summary" style={{ textAlign: 'left' }}>
                {success.regularItems?.length ? <>
                  <div className="summary-group-title">{t.fixedPart}</div>
                  {success.regularItems.map((i, idx) => <div className="total-row" key={`sr-${idx}`}><span>{productName(i.name)} × {formatQty(i.qty)} {unitLabel(i.unit)}</span><b>{formatVND(i.total)}</b></div>)}
                </> : null}
                {success.fruitItems?.length ? <>
                  <div className="summary-group-title fruit">{t.fruitNeedWeigh}</div>
                  {success.fruitItems.map((i, idx) => <div className="total-row" key={`sf-${idx}`}><span>{productName(i.name)} × {formatQty(i.qty)} {unitLabel(i.unit)} · {t.noFixedPrice}</span><b>{t.waitingWeigh}</b></div>)}
                  <p className="fruit-confirm-note">{t.fruitCheckoutNote}<a href={SHOP_INFO.phoneHref}>{SHOP_INFO.phoneDisplay}</a> · <a href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">{t.messageZalo}</a>.</p>
                </> : null}
                {typeof success.shippingFee === 'number' ? <div className="total-row"><span>{t.shippingFee}</span><b>{success.shippingFee === 0 ? t.free : formatVND(success.shippingFee)}</b></div> : null}
              </div>
            ) : null}
            {success.fruitItems?.length ? (
              <div className="zalo-message-box">
                <h3 className="serif" style={{ margin: '0 0 8px' }}>{t.zaloTitle}</h3>
                <p className="meta">{t.zaloNote}</p>
                <textarea readOnly rows={9} value={buildZaloMessage()} aria-label={t.zaloAria} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  <button type="button" className="btn btn-sm" onClick={() => copyZaloMessage(true)}>{t.copyOpenZalo}</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyZaloMessage(false)}>{t.copyOnly}</button>
                  <a className="btn btn-ghost btn-sm" href={SHOP_INFO.phoneHref}>{t.call(SHOP_INFO.phoneDisplay)}</a>
                </div>
                {zaloMsg ? <p className="meta" role="status" aria-live="polite" style={{ marginTop: 8, color: '#2e7d32', fontWeight: 700 }}>{zaloMsg}</p> : null}
              </div>
            ) : null}
            {success.payment ? (
              success.paid ? (
                <p style={{ color: '#2e7d32', fontWeight: 800 }}>{t.paymentReceived}</p>
              ) : (
                <div>
                  {success.payment.qrUrl ? (
                    <img src={success.payment.qrUrl} alt={t.qrAlt(success.id)} style={{ width: 'min(300px, 100%)', height: 'auto', borderRadius: 16, border: '1px solid var(--line)' }} />
                  ) : null}
                  <p style={{ margin: '12px 0 4px' }}>
                    {success.payment.bankCode} · <b>{success.payment.accountNumber}</b>
                    {success.payment.accountHolder ? <><br />{success.payment.accountHolder}</> : null}
                    <br />{t.transferContent} <b>{success.payment.paymentCode}</b>
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 }}>
                    {success.payment.qrUrl ? (
                      <button type="button" className="btn btn-sm" onClick={saveQrImage} disabled={savingQr}>
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>
                        {savingQr ? t.savingImage : t.saveQr}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => navigator.clipboard?.writeText(success.payment!.paymentCode).catch(() => {})}
                    >
                      {t.copyTransfer}
                    </button>
                  </div>
                  <p className="meta" style={{ marginTop: 8 }}>
                    {t.qrPhoneHint1}<b>{t.saveQr}</b>{t.qrPhoneHint2}
                  </p>
                  {qrSaveMsg ? <p className="meta" role="status" aria-live="polite" style={{ marginTop: 6, color: '#2e7d32', fontWeight: 700 }}>{qrSaveMsg}</p> : null}
                  <p className="meta" style={{ marginTop: 10 }}>
                    {success.expired
                      ? t.qrExpired
                      : `${t.waitingPayment}${success.payment.expiresAt ? ` — ${t.remainingTime} ${Math.max(0, Math.floor((Date.parse(success.payment.expiresAt) - nowMs) / 60000))}:${String(Math.max(0, Math.floor(((Date.parse(success.payment.expiresAt) - nowMs) % 60000) / 1000))).padStart(2, '0')}` : ''}. ${t.keepContent(success.payment.paymentCode)}`}
                  </p>
                </div>
              )
            ) : null}
            <p className="meta">{t.paymentSupport}<br />{t.returnsLabel} {t.returnPolicy}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginBottom: 12 }}>
              <a className="btn btn-ghost btn-sm" href={SHOP_INFO.phoneHref}>{t.call(SHOP_INFO.phoneDisplay)}</a>
              <a className="btn btn-ghost btn-sm" href={SHOP_INFO.zaloHref} target="_blank" rel="noreferrer">{t.messageZalo}</a>
            </div>
            <button className="btn" onClick={() => setSuccess(null)}>{t.continueShoppingFull}</button>
          </div></div>
        </div>
      )}
    </div>
  );
}
