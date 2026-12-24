// Normalize later intentional source split to the immutable prior maps only
// when checking historical hashes. New map bytes are checked separately in t304.
const pale=require('../../tools/art/pale-split-1016.json');
function restore(rows,old,ids){
 const out=[];let inserted=false;
 for(const row of rows){if(ids.includes(row[0])){if(!inserted){out.push(...old);inserted=true;}}else out.push(row);}
 return out;
}
module.exports={
 oldScenes:rows=>restore(rows,pale.beforeScenes,pale.afterScenes.map(x=>x.id)),
 oldExteriors:rows=>restore(rows,pale.beforeExteriors,pale.afterExteriors.map(x=>x.id))
};
