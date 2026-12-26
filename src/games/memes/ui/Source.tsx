import { linkOf } from '../art/sources';
import { TEMPLATES } from '../catalog';
import { tx } from '../state';

const Link = ({ src, label }: { src: string; label?: string }) => {
  const { name, href } = linkOf(src);
  return (
    <a href={href} target="_blank" rel="noopener" {...(label !== undefined && { class: 'mf-src', 'aria-label': label, title: label })}>
      {name}
    </a>
  );
};

/** The site a famous picture is shown from. It asks for a link wherever one of its pictures can be seen. */
export const Source = ({ id }: { id: string }) => {
  const src = TEMPLATES[id]?.src;
  return src ? <Link src={src} label={tx.value.credit.picture(linkOf(src).name)} /> : null;
};

/** The same for a whole list of pictures. */
export const Credit = () => {
  const tr = tx.value.credit;
  return (
    <p class="mf-credit">
      {tr.from} <Link src="i/" /> {tr.and} <Link src="m/" />. {tr.rest}
    </p>
  );
};
