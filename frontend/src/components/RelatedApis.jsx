import { useLocation } from 'react-router-dom';
import identity from '../content/identity.json';

export default function RelatedApis() {
  const { pathname } = useLocation();
  const related = identity.related || [];
  if ((pathname !== '/' && pathname !== '/docs') || !related.length) return null;
  return (
    <section className="container related-apis" aria-labelledby="related-apis-title">
      <h2 id="related-apis-title">Related free India data APIs</h2>
      <ul>
        {related.map((p) => (
          <li key={p.portal}>
            <a href={p.portal}>{p.name}</a>
            {`: ${p.oneLiner}`}
          </li>
        ))}
      </ul>
    </section>
  );
}
