import { NextResponse } from 'next/server';
import { deleteProduct, updateProduct } from '@/lib/store';
import { requireAdmin } from '@/lib/admin-auth';
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const denied=requireAdmin(req);if(denied)return denied;const{id}=await params;const body=await req.json().catch(()=>({}));
 if(!('sellByFruit'in body)&&!('pricePerFruit'in body))return NextResponse.json({ok:false,error:'Thiếu setting bán theo quả.'},{status:400});
 const raw=body.pricePerFruit;const pricePerFruit=raw===null||raw===''||raw===undefined||Number(raw)===0?undefined:Number(raw);
 if(pricePerFruit!==undefined&&(!Number.isFinite(pricePerFruit)||pricePerFruit<0))return NextResponse.json({ok:false,error:'Giá theo quả phải là số tiền hợp lệ.'},{status:400});
 const sellByFruit=pricePerFruit?true:Boolean(body.sellByFruit);
 try{const product=await updateProduct(id,{sellByFruit,pricePerFruit});return NextResponse.json({ok:true,product,message:!sellByFruit?'Đã tắt bán theo quả cho mặt hàng này.':pricePerFruit?`Đã bật bán theo quả với giá cố định ${pricePerFruit.toLocaleString('vi-VN')}đ/quả. Đơn theo quả sẽ không tách.`:'Đã bật bán theo quả chưa có giá cố định. Đơn theo quả sẽ tách để shop cân và xác nhận.'})}
 catch(e){return NextResponse.json({ok:false,error:(e as Error).message},{status:502})}
}
export async function PUT(req:Request,{params}:{params:Promise<{id:string}>}){
 const denied=requireAdmin(req);if(denied)return denied;const{id}=await params;const body=await req.json();
 try{return NextResponse.json({ok:true,product:await updateProduct(id,body)})}catch(e){return NextResponse.json({ok:false,error:(e as Error).message},{status:502})}
}
export async function DELETE(req:Request,{params}:{params:Promise<{id:string}>}){
 const denied=requireAdmin(req);if(denied)return denied;const{id}=await params;
 try{await deleteProduct(id);return NextResponse.json({ok:true})}catch(e){return NextResponse.json({ok:false,error:(e as Error).message},{status:502})}
}
