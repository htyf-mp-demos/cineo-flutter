const mockRoot='/documents/__htyf_cineo_cache__',mockFolder=`${mockRoot}/${'a'.repeat(32)}`;
jest.mock('@dr.pogodin/react-native-fs',()=>({DocumentDirectoryPath:'/documents',exists:jest.fn(async(path:string)=>path===mockRoot||path===mockFolder),readDir:jest.fn(async(path:string)=>path===mockRoot?[{name:'a'.repeat(32),path:mockFolder,isDirectory:()=>true},{name:'outside',path:`${mockRoot}/outside`,isDirectory:()=>true}]:[{name:'segment_000000.ts',size:100,isFile:()=>true},{name:'index.m3u8',size:25,isFile:()=>true},{name:'segment.tmp',size:99,isFile:()=>true},{name:'segment_000001.ts.tmp-abc-1',size:300,isFile:()=>true},{name:'meta.json',size:10,isFile:()=>true}])}));
jest.mock('react-native-quick-crypto',()=>({__esModule:true,default:{}}));
import {createDownloadIO} from '../src/platform/downloadIO';
test('缓存统计读取本应用的实际文件并排除临时文件',async()=>{const io=createDownloadIO(()=>false);expect(await io.stats!()).toEqual({totalBytes:125,fileCount:2});});
