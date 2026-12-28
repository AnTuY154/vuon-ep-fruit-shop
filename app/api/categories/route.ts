import { NextResponse } from 'next/server';
import { getCategories } from '@/lib/store';
export async function GET(){try{return NextResponse.json({ok:true,categories:await getCategories(),source:'supabase'})}catch(e){return NextResponse.json({ok:false,error:(e as Error).message},{status:503})}}
