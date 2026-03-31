import Link from 'next/link';
import styles from './styles.module.scss';
interface ButtonProps {
  children: React.ReactNode;
  as?: 'button' | 'link';
  onClick?: () => void;
  link?: string;
}
export default function Button({
  children,
  as = 'link',
  link,
  onClick,
  ...props
}: ButtonProps) {
  if (as === 'button') {
    return (
      <button
        className={styles.button}
        {...props}
        type="button"
        onClick={onClick}
      >
        {children}
      </button>
    );
  }

  if (as === 'link' && link) {
    return (
      <Link className={styles.button} href={link}>
        {children}
      </Link>
    );
  }
}
