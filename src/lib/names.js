// What the page calls the visitor's art and what it makes, in words and in file names.

const MADE = { flag: 'flag', balloon: '3D balloon', heart: '3D heart' };
const STYLE = { waving: 'waving', straight: 'straight', shiny: 'shiny', matte: 'matte', cut: 'cut to heart', heart: 'cut to heart', fit: 'fit inside' };

/** A file name as a title: "new_mexico.svg" reads "New Mexico". */
export const title = (fileName) => fileName.replace(/\.svg$/i, '').split(/[_\-\s]+/).filter(Boolean)
  .map((part) => part[0].toUpperCase() + part.slice(1)).join(' ');

/** What the download box says is being downloaded, e.g. "Texas 3D balloon, matte". */
export const downloadLine = (name, make, style) => [name, `${MADE[make]}, ${STYLE[style]}`].filter(Boolean).join(' ');

/** The downloaded file's name. A flag whose name already ends in "flag" is not called "flag" twice. */
export const fileName = (artName, make, ext) =>
  `${make === 'flag' ? (/flag$/i.test(artName) ? artName : `${artName}-flag`) : `${artName}-${make}`}.${ext}`;
