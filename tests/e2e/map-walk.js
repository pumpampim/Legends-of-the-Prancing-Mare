// Test through the same bounded city movement entry point the player uses.
async function walkCity(f,x,y,tap=l=>l.click()){
 const target=x+'_'+y,current=f.locator('.cell.current');
 if(await current.getAttribute('data-cell')===target)return;
 await tap(f.locator('[data-cell="'+target+'"]'));
 for(let i=0;i<100;i++){
   const where=await current.getAttribute('data-cell');
   if(where===target)return;
   const more=f.locator('#scene-continue-route');
   await f.locator('.cell.current[data-cell="'+target+'"], #scene-continue-route').first().waitFor({state:'visible'});
   // Pending transaction disables the button; click/tap wait for enable.
   if(await current.getAttribute('data-cell')===target)return;
   await tap(more);
 }
 throw Error('Route did not reach '+target);
}
module.exports={walkCity};
