document.addEventListener('DOMContentLoaded', function(){
  // show step animation if element present
  const el = document.querySelector('.step-anim');
  if (el) {
    setTimeout(()=> el.classList.add('show'), 120);
  }
});
