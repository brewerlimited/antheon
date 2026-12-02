export const services = {
  extensions: {name:'Extensions',short:'A little more living space.',headline:'Make room for what’s next.',caption:'A new chapter for your home.',icon:'M3 10 12 3l9 7v11H3V10Zm6 11v-8h6v8',image:'extension.webp'},
  walls: {name:'Walls',short:'Boundaries with character.',headline:'Give your space some shape.',caption:'A boundary, beautifully considered.',icon:'M2 5h20v14H2V5Zm0 7h20M8 5v7m8-7v7M5 12v7m8-7v7m7-7v7',image:'curved-wall.webp'},
  brickwork: {name:'Brickwork',short:'Precision in every course.',headline:'Start with the right foundations.',caption:'Good brickwork. Down to the detail.',icon:'M3 4h18v16H3V4Zm0 5h18M3 15h18m-9-11v5m-6 0v6m12-6v6m-6 0v5',image:'brick-texture.webp'},
  stonework: {name:'Stonework',short:'Natural materials. Lasting appeal.',headline:'Bring a little nature home.',caption:'Traditional stone. Your point of view.',icon:'m3 5 6-2 5 3 7-1 1 8-4 8-8-2-7 2V5Zm0 8 7-3 4-4m-4 4 8 3 3-8m-11 5v9m8-6v8',image:'dressed-ragstone-wall.webp'},
  decorative: {name:'Decorative work',short:'Something a little different.',headline:'It’s all in the details.',caption:'A feature that makes the place yours.',icon:'M4 21V11a8 8 0 0 1 16 0v10m-12 0V11a4 4 0 0 1 8 0v10M2 21h20M4 11h4m8 0h4M12 3v4',image:'decorative-brick-panel.webp'},
  repointing: {name:'Repointing',short:'A fresh future for old walls.',headline:'Keep the character. Renew it.',caption:'Care for the work that came before.',icon:'M3 5h18M3 12h18M3 19h18M9 5v7m7 0v7M5 2v3m14-3v3',image:'railing-stone-wall.webp'},
  repairs: {name:'Repairs',short:'Put things right, properly.',headline:'Good things are worth repairing.',caption:'Show us what needs a little care.',icon:'M3 5h18v14H3V5Zm10-2-3 7 5 2-5 9M3 12h6m7 0h5',image:'parapet-restoration.webp'},
  alterations: {name:'Alterations',short:'Reimagine the space you have.',headline:'Same home. New possibilities.',caption:'An opening to something better.',icon:'M3 21V5h18v16M8 21V10h8v11M1 21h9m4 0h9',image:'porch-garage-extension.webp'}
};
export const base = {houseWidth:8,houseDepth:7,width:4.5,depth:3.5,height:2.8,storeys:1,placement:'rear',offset:0,roof:'flat',glazing:'bifold',material:'red',wallStyle:'straight',piers:true,gate:false,detail:'arch',openingWidth:2.4,openingHeight:2.1,condition:'weathered',area:15,bond:'stretcher',mortar:'light'};
export const defaults = Object.fromEntries(Object.keys(services).map(id=>[id,{...base,...({walls:{width:6,depth:.35,height:1.8},brickwork:{width:5,depth:.35,height:2.1},stonework:{width:6,depth:.5,height:1.8,material:'stone'},decorative:{width:3,depth:1.5,height:2.5,detail:'arch'},repointing:{width:5,depth:.3,height:2.5,material:'red'},repairs:{width:4,depth:.3,height:2,condition:'cracked'},alterations:{width:4,depth:3,height:2.8,detail:'opening'}}[id]||{})}]));
export const materials = {red:{name:'Heritage red',color:'#a4604a',caption:'Warm clay brick'},buff:{name:'Soft buff',color:'#c4ad79',caption:'A lighter finish'},stone:{name:'Kentish stone',color:'#aaa897',caption:'Natural character'},render:{name:'Warm white',color:'#e4e1d5',caption:'A clean rendered finish'},flint:{name:'Flint',color:'#737a74',caption:'Texture and depth'}};
export function icon(path,cls=''){return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;}
export const measure = (n)=>Number(n).toFixed(1).replace(/\.0$/,'');
export function metrics(service,cfg){
 if(service==='extensions')return [{label:'Footprint',value:measure(cfg.width*cfg.depth),unit:'m²'},{label:'Width',value:measure(cfg.width),unit:'m'},{label:'Depth',value:measure(cfg.depth),unit:'m'}];
 if(service==='alterations')return [{label:'Opening',value:measure(cfg.openingWidth),unit:'m'},{label:'Height',value:measure(cfg.openingHeight),unit:'m'},{label:'Type',value:cfg.detail==='garage'?'Conversion':'Opening',unit:''}];
 return [{label:'Length',value:measure(cfg.width),unit:'m'},{label:'Height',value:measure(cfg.height),unit:'m'},{label:service==='decorative'?'Depth':'Face area',value:measure(service==='decorative'?cfg.depth:cfg.width*cfg.height),unit:service==='decorative'?'m':'m²'}];
}
export function cleanConfig(service,incoming={}){
 incoming=incoming&&typeof incoming==='object'?incoming:{};
 const out={...defaults[service]};
 const ranges={houseWidth:[4,16],houseDepth:[4,16],width:[service==='extensions'?2:1,12],depth:[service==='extensions'?1.5:.2,8],height:[.5,4],storeys:[1,2],offset:[-20,20],openingWidth:[1,6],openingHeight:[1.8,3.2],area:[1,100]};
 for(const [key,[min,max]] of Object.entries(ranges)){if(Number.isFinite(Number(incoming[key])))out[key]=Math.min(max,Math.max(min,Number(incoming[key])));}
 for(const [key,values] of Object.entries({placement:['rear','side'],roof:['flat','pitched','lantern'],glazing:['bifold','french','window'],material:Object.keys(materials),wallStyle:['straight','corner'],detail:['arch','steps','pillars','panel','opening','garage'],condition:['weathered','cracked','loose'],bond:['stretcher','flemish'],mortar:['light','warm','dark']})){if(values.includes(incoming[key]))out[key]=incoming[key];}
 for(const key of ['piers','gate'])if(typeof incoming[key]==='boolean')out[key]=incoming[key];
 out.storeys=Math.round(out.storeys);
 if(service==='alterations'){out.width=Math.max(2,out.width);out.height=Math.max(2.1,out.height);out.openingWidth=Math.min(out.openingWidth,out.width-.5);out.openingHeight=Math.min(out.openingHeight,Math.floor((out.height-.25)*10)/10);}
 const edge=out.placement==='side'?out.houseDepth:out.houseWidth;
 const along=out.placement==='side'?out.depth:out.width;
 out.offset=Math.max(-(edge+along)/2+1,Math.min((edge+along)/2-1,out.offset));
 return out;
}
