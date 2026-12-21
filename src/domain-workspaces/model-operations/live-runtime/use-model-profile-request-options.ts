'use client';
import { modelReadFailure } from './model-read-failure.ts';
import{useCallback,useEffect,useRef,useState}from'react';
import{assertModelProfileRequestOptions,type ModelProfileRequestOptions}from'../work-model/profile-requests/model-profile-preparation-contract.ts';
import{modelProfileOptionsPreview}from'../read-model/fixtures/model-review-preview.fixture.ts';
export function useModelProfileRequestOptions(open:boolean,preview:boolean){
 const[options,setOptions]=useState<ModelProfileRequestOptions|null>(null),[status,setStatus]=useState<'idle'|'loading'|'current'|'unavailable'>('idle'),[failure,setFailure]=useState<ReturnType<typeof modelReadFailure>|null>(null);const sequence=useRef(0);
 const refresh=useCallback(async()=>{const token=++sequence.current;setStatus('loading');setFailure(null);if(preview){setOptions(modelProfileOptionsPreview());setStatus('current');return;}
 try{const response=await fetch('/api/model-operations/request-options',{cache:'no-store',signal:AbortSignal.timeout(15000)});const body:unknown=await response.json().catch(()=>null);if(!response.ok)throw response;const next=assertModelProfileRequestOptions(body);if(sequence.current===token){setOptions(next);setStatus('current');}}
 catch(cause){if(sequence.current===token){setOptions(null);setStatus('unavailable');setFailure(modelReadFailure(cause,"Workflow setup unavailable","Couldn’t load the available AI capabilities.","Retry workflow setup"));}}
 },[preview]);
 useEffect(()=>{if(open)void refresh();return()=>{sequence.current++;};},[open,refresh]);
 return{options,status,failure,refresh};
}
