document.querySelectorAll(".muse-copy").forEach(button=>{
 button.addEventListener("click",async()=>{
  const card=button.closest(".muse-entry");
  const field=card.querySelector("textarea");
  const status=card.querySelector(".muse-status");
  try {
   if(!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
   await navigator.clipboard.writeText(field.value);
   status.textContent="コピーしました。Museのチャットに貼り付けてください。";
  } catch {
   card.querySelector("details").open=true;
   field.focus();
   field.select();
   status.textContent="文章を選択しました。コピーしてMuseに貼り付けてください。";
  }
 });
});
