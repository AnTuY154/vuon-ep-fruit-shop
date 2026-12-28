import { NextResponse } from 'next/server';
import { updateOrder } from '@/lib/store';
import { requireAdmin } from '@/lib/admin-auth';
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const denied=requireAdmin(req);if(denied)return denied;const{id}=await params;const body=await req.json().catch(()=>({}));
 try{const order=await updateOrder(id,{status:body.status,paymentStatus:body.paymentStatus});return NextResponse.json({ok:true,order})}
 catch(e){return NextResponse.json({ok:false,error:(e as Error).message},{status:502})}
}
