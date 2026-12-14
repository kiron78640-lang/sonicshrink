// Shared by the media router, search and offline guide, including the PDF page.
window.ssCatalog=(()=>{
const tools={audio:['Audio compressor','Bitrate presets, custom kbps and batch MP3','audio','audio'],cutter:['Music cutter','Precision trim and ringtone export','cut','cutter'],master:['Audio mastering','Equalizer, gain and normalization','adjust','audio','lab'],video:['Video compressor','Resolution and target size','video','video'],gif:['GIF maker','Frame rate, width and animated loops','gif','gif'],extract:['Video to MP3','Extract the soundtrack','music','extract'],photo:['AI styles','Restoration, product shots and creative styles','wand','photo'],photoedit:['Photo editor','Crop, rotate, adjust and export locally','adjust','photo','lab'],record:['Voice recorder','Record microphone audio','record','tool','record'],noise:['Noise reduction','Clean steady background noise','noise','tool','noise'],merge:['Merge audio','Join audio clips in order','merge','tool','merge'],split:['Split audio','Divide a recording into parts','split','tool','split'],mergevideo:['Merge video','Combine video clips','videomerge','tool','video'],background:['Remove background','Cloud AI cutout + manual erase / restore','cutout','tool','background'],upscale:['AI Upscaler','AI-enhanced 2× or 4× output','expand','tool','upscale'],compress:['Compress image','Choose format and quality','compress','tool','compress'],resize:['Resize image','Width, height and aspect ratio','crop','tool','resize']};
tools.pdf=['PDF Studio','Merge, split, protect, repair and OCR documents','pdf','external'];
tools.filters=['Photo filters','Color grades, light and contrast','filters','photo'];
tools.erase14=['Magic Eraser','Brush over an object to remove it with AI','erase','photo'];
tools.product14=['AI Product Photography','Catalogue shots and studio lighting','product','photo'];
const groups={image:['compress','resize','photoedit','filters'],audio:['audio','cutter','noise','master','merge','split','record'],video:['extract','video','gif','mergevideo'],photo:['photo','erase14','product14','background','upscale'],more:['pdf','photo','filters','record','noise','merge','split','mergevideo','background','upscale','compress','resize','photoedit']};
const docs={merge:'Merge PDF',split:'Split PDF',compress:'Compress PDF',ocr:'Scanned PDF OCR',repair:'Repair PDF',unlock:'Unlock PDF',lock:'Lock PDF',batch:'Batch split PDF',watermark:'Watermark PDF',organize:'Organize PDF',number:'PDF page numbers',imgpdf:'Images to PDF',pdfimg:'PDF to images',rotate:'Rotate PDF',remove:'Remove PDF pages',blank:'Insert blank PDF page',text:'Extract PDF text',reverse:'Reverse PDF pages',odd:'Odd or even PDF pages',docx:'PDF to Word (text)'};
return {tools,groups,docs,params:new URLSearchParams(location.search)};
})();

window.ssScrollStart=options=>{
    const viewport=matchMedia('(max-width:1399px)').matches&&!document.documentElement.classList.contains('embedded')?document.body:window;
    viewport.scrollTo(options);
};
