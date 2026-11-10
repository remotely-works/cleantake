import {getProject} from '@/lib/editor/storage.mjs';
import {state} from '@/lib/editor/api.mjs';
import {Editor} from '@/components/editor/Editor';
import type {EditorState} from '@/components/editor/types';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;return <Editor key={id} initial={await state(await getProject(id)) as EditorState}/>}
