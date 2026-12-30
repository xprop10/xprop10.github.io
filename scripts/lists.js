/* Fills the lists on the bookmarks page. Load after data.js. */

function renderList(list, containerId) {
  document.getElementById(containerId).innerHTML = list
    .map(({ url, title }) => `<li><a href="${url}">${title}</a></li>`)
    .join('');
}

renderList(blogroll, 'blogroll-list');
renderList(bookmarks, 'bookmarks-list');
