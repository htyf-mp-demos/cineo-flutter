import {retainStatus} from './poster.ts';
import {demoMedia} from './demo.ts';
import {MacCmsClient, type Media, type MediaPage} from './macCms.ts';
import type {StoredSource} from './sourceStore';
/** 默认源的浏览与搜索；未设置时与源应用一样使用演示目录。 */
export class Catalog {
  constructor(private readonly client = new MacCmsClient(), private readonly snapshot?:(id:string)=>Media|undefined) {}
  async page(source: StoredSource | undefined, options: {query?:string; category?:string; categoryIds?:string[]; page?:number} = {}): Promise<MediaPage> {
    if (source) {
      const ids=[...new Set((options.categoryIds??(options.category?[options.category]:[])).map(id=>id.trim()).filter(Boolean))];
      if(!ids.length)return this.client.listPage(source, options);
      const pages=await Promise.all(ids.map(category=>this.client.listPage(source,{query:options.query,category,page:options.page})));
      const seen=new Set<string>(),items:Media[]=[];
      for(const page of pages)for(const item of page.items)if(!seen.has(item.id)){seen.add(item.id);items.push(item);}
      return {items,page:options.page??1,pageCount:Math.max(1,...pages.map(page=>page.pageCount)),limit:pages.reduce((sum,page)=>sum+page.limit,0),total:pages.reduce((sum,page)=>sum+page.total,0),hasMore:pages.some(page=>page.hasMore)};
    }
    const term=options.query?.trim().toLowerCase()??'';
    const filtered=demoMedia.filter(item => !term || [item.title,item.description,...item.genres].join(' ').toLowerCase().includes(term));
    const page=Math.max(1,options.page??1), limit=20, pageCount=Math.max(1,Math.ceil(filtered.length/limit));
    return {items:filtered.slice((page-1)*limit,page*limit),page,pageCount,limit,total:filtered.length,hasMore:page<pageCount};
  }
  /** 来源已删除或演示媒体直接使用已有快照；远端详情不存在则返回 null。 */
  async detail(media: Media, source: StoredSource | undefined): Promise<Media | null> {if(!source||!media.remoteId)return media;
    const result=await this.client.detail(source,media.remoteId);
    if(!result||result.coverStatusKnown)return result;
    return retainStatus(result,media.id===result.id&&media.coverStatusKnown?media:this.snapshot?.(result.id));}
}
