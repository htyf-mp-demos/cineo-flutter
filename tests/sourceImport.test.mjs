import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSourceConfig} from '../src/core/sourceImport.ts';
import {defaultSourceConfig} from '../src/core/defaultSources.ts';

test('内置来源配置包含 360 源和其他资源站且可直接解析',()=>{const result=parseSourceConfig(defaultSourceConfig,{allowInsecureHttp:true,includeAdult:true});assert.equal(result.issues.length,0);assert.equal(result.sources.length,20);assert.equal(result.sources.find(item=>item.id==='ruyi')?.name,'如意资源');assert.equal(result.sources.find(item=>item.id==='zy360')?.baseUrl,'https://360zy.com/api.php/provide/vod');});
test('导入有效项，同时报告不安全 HTTP、成人及错误配置', () => {
 const config = JSON.stringify({cache_time:7200,api_site:{ok:{name:' 影院 ',api:'https://a.test/api',is_adult:false}, adult:{name:'成人',api:'https://b.test',is_adult:true}, plain:{name:'普通',api:'http://c.test'}, bad:{name:'坏',api:'file:///a'}}});
 const result = parseSourceConfig(config,{includeAdult:false});
 assert.equal(result.sources.length,1); assert.equal(result.sources[0].name,'影院'); assert.equal(result.sources[0].cacheTtlSeconds,7200); assert.equal(result.issues.length,3);
 const allowed = parseSourceConfig(config,{allowInsecureHttp:true}); assert.equal(allowed.sources.length,3); assert.equal(allowed.sources[1].isAdult,true);
});
test('无效根节点及字段不会生成来源', () => {
 assert.equal(parseSourceConfig('[]').sources.length,0);
 assert.match(parseSourceConfig('{}').issues[0].message,/api_site/);
 assert.match(parseSourceConfig('{').issues[0].message,/JSON/);
 assert.equal(parseSourceConfig(JSON.stringify({api_site:{x:{name:'X',api:'https://x.test',is_adult:1}}})).sources.length,0);
});
