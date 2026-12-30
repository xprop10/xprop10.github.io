/* Dark mode switch. The site is dark until a reader picks light in the nav, and
   the choice is remembered. Load it in <head> so no page flashes the wrong colours. */
{
  const root = document.documentElement;
  const button = document.createElement('button');
  button.id = 'theme';
  button.type = 'button';

  const apply = () => {
    root.dataset.theme = localStorage.getItem('theme') || 'dark';
    button.textContent = root.dataset.theme === 'dark' ? 'Light' : 'Dark';
  };

  button.addEventListener('click', () => {
    localStorage.setItem('theme', root.dataset.theme === 'dark' ? 'light' : 'dark');
    apply();
  });
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('nav').append(' \u00a0 \u2022 \u00a0 ', button);
  });
  apply();
}
