import {SourceStore} from './sourceStore.ts';
import {MediaStore} from './mediaStore.ts';
import type {RemoteChanges,HubRemoteMaterializer} from './hubPull';
/** 先保存站点，再应用墓碑与媒体记录；中途中断可由远端日志幂等重放。 */
export class HubLocalMaterializer implements HubRemoteMaterializer {
 constructor(private readonly sources:SourceStore,private readonly media:MediaStore,private readonly sha256:(value:string)=>string,private readonly dramaBase:()=>string|undefined=()=>undefined,private readonly pending:()=>string[]=()=>[]){}
 async apply(batch:RemoteChanges):Promise<void>{
  const before=this.sources.list();this.sources.applyHubSites(batch.changes,batch.missing,this.sha256);
  const sources=this.sources.list(),known=[...sources,...before.filter(old=>!sources.some(value=>value.id===old.id))];
  const pending=this.pending();
  const removed=batch.missing.filter(item=>item.entity!=='site'&&(item.entity==='favorite'||!pending.includes(item.key.split(':').slice(0,2).join(':')))).map(item=>({...item,deleted:true}));
  this.media.applyHubMedia(removed,known,this.sha256,this.dramaBase(),true);
  this.media.applyHubMedia([...batch.changes,...batch.mediaRecords],known,this.sha256,this.dramaBase());
 }
}
