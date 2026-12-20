const mockFiles = new Map<string, string>();
let mockFailDestination = '';

jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/documents',
  mkdir: jest.fn(async () => {}),
  exists: jest.fn(async (path: string) => mockFiles.has(path)),
  readFile: jest.fn(async (path: string) => {const value=mockFiles.get(path);if(value===undefined)throw new Error('missing');return value;}),
  writeFile: jest.fn(async (path: string, value: string) => {mockFiles.set(path,value);}),
  unlink: jest.fn(async (path: string) => {mockFiles.delete(path);}),
  moveFile: jest.fn(async (from: string, to: string) => {if(mockFailDestination===to){mockFailDestination='';throw new Error('move failed');}const value=mockFiles.get(from);if(value===undefined||mockFiles.has(to))throw new Error('move invalid');mockFiles.delete(from);mockFiles.set(to,value);}),
  readDir: jest.fn(async (directory: string) => [...mockFiles.entries()].filter(([path])=>path.startsWith(`${directory}/`)&&!path.slice(directory.length+1).includes('/')).map(([path,value])=>({name:path.slice(directory.length+1),size:value.length,isFile:()=>true}))),
  stat: jest.fn(async (path: string) => ({size:mockFiles.get(path)?.length??0,isFile:()=>mockFiles.has(path)})),
  downloadFile: jest.fn(({toFile}: {toFile:string}) => ({promise:(async()=>{mockFiles.set(toFile,'image');return {statusCode:200};})()})),
}));
jest.mock('react-native-quick-crypto', () => ({__esModule:true,default:{createHash:()=>({update:()=>({digest:()=> 'a'.repeat(64)})})}}));

import {createTmdbCacheIO} from '../src/platform/tmdbCacheIO';

beforeEach(()=>{mockFiles.clear();mockFailDestination='';});
test('替换失败时保留原有数据并清除临时文件',async()=>{
  const io=createTmdbCacheIO(),relative='overrides.json',absolute='/documents/__htyf_cineo_tmdb_cache__/overrides.json';
  await io.write(relative,'old');mockFailDestination=absolute;await expect(io.write(relative,'new')).rejects.toThrow('move failed');expect(await io.read(relative)).toBe('old');expect([...mockFiles.keys()]).toEqual([absolute]);
});
test('中断后能恢复备份并限制访问缓存根目录',async()=>{
  const io=createTmdbCacheIO(),relative=`metadata/${'a'.repeat(64)}.json`,absolute=`/documents/__htyf_cineo_tmdb_cache__/${relative}`;
  mockFiles.set(`${absolute}.bak`,'saved');expect(await io.read(relative)).toBe('saved');expect(mockFiles.has(absolute)).toBe(true);await expect(io.read('../outside')).rejects.toThrow('无效的 TMDB 缓存路径');
});
