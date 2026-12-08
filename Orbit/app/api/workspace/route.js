import { owner,read,write } from "../../../db/workspace";
import { parsePatch } from "../../../lib/schema";
export const dynamic="force-dynamic";
const json=(v,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){const id=await owner();if(!id)return json({error:"请登录后查看记录。"},401);try{return json(await read(id));}catch{return json({error:"暂时无法读取记录。"},503);}}
export async function POST(req){const id=await owner();if(!id)return json({error:"登录后可保存记录。"},401);
 if(!req.headers.get("content-type")?.includes("application/json"))return json({error:"请求格式错误。"},415);
 let value;try{value=parsePatch(await req.json());}catch{return json({error:"无效数据。"},400);}if(!value)return json({error:"请检查字段长度、日期和网址格式。"},400);
 try{return await write(id,value.revision,value.patch)?json({revision:value.revision+1}):json({error:"其他页面已更新记录，请核对后重试。"},409);}catch{return json({error:"保存遇到问题，请重试。"},503);}
}
