import { NextResponse } from 'next/server';
import { cloudinaryConfig } from '@/lib/cloudinary';
import { requireAdmin } from '@/lib/admin-auth';
import { sepayPublicStatus } from '@/lib/sepay';
export async function GET(req:Request){const denied=requireAdmin(req);if(denied)return denied;const c=cloudinaryConfig();return NextResponse.json({ok:true,database:{configured:Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.SUPABASE_SERVICE_ROLE_KEY),label:'Supabase DB — sản phẩm, danh mục, đơn hàng, hồ sơ và thông báo'},adminLogin:'Đăng nhập Supabase bằng tài khoản được cấp quyền admin.',sepay:sepayPublicStatus(),cloudinary:{...c,label:c.configured?`Đã nối Cloudinary (cloud ${c.cloudName}, preset ${c.uploadPreset})`:'Chưa cấu hình Cloudinary'}})}
