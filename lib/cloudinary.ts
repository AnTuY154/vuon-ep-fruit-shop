/**
 * Ảnh sản phẩm lưu trên Cloudinary (gói Free: 25 credits/tháng, không cần thẻ).
 * Upload dùng unsigned preset nên chỉ cần 2 biến public, KHÔNG cần API secret:
 * - NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME — tên cloud trong dashboard Cloudinary.
 * - NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET — preset kiểu "Unsigned" (Settings → Upload → Add upload preset).
 * Chưa cấu hình thì Admin vẫn nhập link ảnh tay được.
 */
export function cloudinaryConfig() {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || '';
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || '';
  return { cloudName, uploadPreset, configured: Boolean(cloudName && uploadPreset) };
}

export async function uploadImage(file: File): Promise<string> {
  const { cloudName, uploadPreset } = cloudinaryConfig();
  if (!cloudName || !uploadPreset) {
    throw new Error('Chưa cấu hình Cloudinary — điền NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME và NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET vào .env.local (xem README).');
  }
  // Preset `Hoa Qua` là Unsigned và không tự giới hạn format/dung lượng.
  // Kiểm tra ở Admin trước khi gửi; giới hạn tài khoản hiện tại là ảnh 10 MB.
  if (!file.type.startsWith('image/')) throw new Error('File đã chọn không phải ảnh.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Ảnh vượt quá 10 MB. Vui lòng chọn ảnh nhỏ hơn.');
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', uploadPreset);
  // Không gửi folder từ client: preset `Hoa Qua` tự quyết folder lưu ảnh
  // (kiểm chứng upload thật ngày 28/12/2026 ảnh vào folder `hoaqua`).
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: fd });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Upload thất bại (${res.status})`);
  return data.secure_url as string;
}

/** Chèn transform tự nén + resize vào URL Cloudinary; ảnh host khác giữ nguyên. */
export function optimizeUrl(url: string, width = 800) {
  if (!url || !url.includes('res.cloudinary.com') || url.includes('/upload/f_auto')) return url;
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width}/`);
}
