import { maidenLine } from '../data/names';
import { D } from '../data/descendants';

/** One portrait size for the Klasyczny and Tablica views. */
export const PORTRAIT = D.AVATAR;
const AVATAR = PORTRAIT;

/** Initials on a quiet linen disc, drawn locally (no external image service, works offline and inside artifacts). */
export const avatarUrl = (p: { label: string; image?: string }) => {
  if (p.image) return p.image;
  const words = p.label.replace(/\(.*?\)/g, ' ').split(/\s+/).filter(w => /\p{Lu}/u.test(w[0] || ''));
  const initials = (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || p.label || '?').slice(0, 1)).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#dfe3d7"/><text x="40" y="43" dominant-baseline="middle" text-anchor="middle" font-family="Alegreya, Georgia, serif" font-size="32" font-weight="700" fill="#1e2940">${initials.replace(/[<>&"]/g, '')}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

// The avatar is centred vertically in the node box, because that is where
// relatives-tree routes spouse and parent/child connectors.
function PersonNode({ data, height, photo }: { data: any; height: number; photo?: string }) {
  const role = data.role || 'Rodzina';
  
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      fontFamily: 'var(--sans)',
      width: '100%',
      boxSizing: 'border-box',
      padding: `${height / 2 - AVATAR / 2}px 8px 0`,
      background: 'transparent',
    }}>
      
      {/* Avatar Circle */}
      <div style={{
        width: `${AVATAR}px`,
        height: `${AVATAR}px`,
        flexShrink: 0,
        boxSizing: 'border-box',
        borderRadius: '50%',
        backgroundColor: 'var(--paper)',
        border: data.isSelected ? '3px solid var(--thread)' : data.isRoot ? '3px solid var(--ink)' : '3px solid var(--paper)',
        boxShadow: data.isSelected ? '0 0 0 4px rgba(168, 35, 46, 0.25)' : '0 0 0 1px var(--rule)',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '8px',
        position: 'relative',
        zIndex: 1
      }}>
        <img 
          src={photo || avatarUrl(data)}
          alt={data.label}
          style={{ width: '100%', height: '100%', objectFit: 'cover', filter: data.deceased ? 'grayscale(1)' : 'none' }}
        />
      </div>

      {/* Name and Role */}
      <div style={{ 
        fontFamily: 'var(--serif)',
        fontWeight: 700,
        color: 'var(--ink)',
        fontSize: '15px',
        textAlign: 'center',
        lineHeight: '1.2',
        maxWidth: '100%',
        overflowWrap: 'anywhere',
        background: 'var(--linen)',
        padding: '0 3px',
      }}>
        {data.deceased && !data.label.includes('†') ? `${data.label} †` : data.label}
      </div>
      {maidenLine(data) && (
        <div className="node-maiden" style={{
          fontFamily: 'var(--serif)',
          fontStyle: 'italic',
          fontSize: '13px',
          color: 'var(--ink)',
          textAlign: 'center',
          background: 'var(--linen)',
          padding: '0 3px',
        }}>
          {maidenLine(data)}
        </div>
      )}
      <div style={{
        fontSize: '12px',
        color: 'var(--muted)',
        marginTop: '2px',
        textAlign: 'center',
        background: 'var(--linen)',
        padding: '0 3px',
      }}>
        {role}
      </div>
    </div>
  );
}

export default PersonNode;
