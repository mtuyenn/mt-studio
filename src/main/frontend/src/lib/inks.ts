// Paint assets are versioned through the same media reference as a logo or photograph.
export const inks=[
 ['ffffff','Trắng'],['151823','Than'],['fbbf24','Vàng kim'],['67e8f9','Cyan'],['bdabff','Tím nhạt'],['ed6d55','San hô'],['17465a','Xanh navy']
] as const;
export const inkUrl=(hex:string)=>'/media/templates/pro-ink-'+hex+'.png';
