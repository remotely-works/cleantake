"use client";
import {useStoredString} from "@/lib/product/preferences";
import {useProduct} from "./ui";
export function ReviewInbox(){
 const {data,store,navigate}=useProduct();
 const [memberId]=useStoredString("flask-active-member","john");
 const notices=data.inbox.filter(item=>item.memberId===memberId&&["mention","reply"].includes(item.kind)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 return <div className="review-inbox"><h2>Updates</h2>{notices.map(item=><div key={item.id} className="inbox-item"><button onClick={()=>navigate(`/a/${item.versionId}?pin=1${item.feedbackId?`&comment=${item.feedbackId}`:""}`)}>{item.text}</button><button onClick={()=>void store.mutate(`inbox/${item.id}`,"PATCH",{read:!item.readAt})}>{item.readAt?"Mark unread":"Mark read"}</button></div>)}{!notices.length&&<p>No new mentions or replies.</p>}</div>
}
