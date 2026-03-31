'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import styles from './styles.module.scss';

export interface CatalogFilterOption {
  value: string;
  label: string;
}

export interface CatalogFilterSection {
  id: string;
  title: string;
  paramKey: string;
  options: CatalogFilterOption[];
  allLabel?: string;
}

interface CatalogFiltersProps {
  sections: CatalogFilterSection[];
  mobileButtonLabel?: string;
  drawerTitle?: string;
  managedParamKeys?: string[];
  autoApplySectionIds?: string[];
}

type FilterSelections = Record<string, string>;

function getSelectionsFromSearchParams(
  sections: CatalogFilterSection[],
  searchParams: URLSearchParams,
): FilterSelections {
  return sections.reduce<FilterSelections>((acc, section) => {
    const paramValue = searchParams.get(section.paramKey) || '';
    const isValid = section.options.some((option) => option.value === paramValue);

    acc[section.id] = isValid ? paramValue : '';
    return acc;
  }, {});
}

export default function CatalogFilters({
  sections,
  mobileButtonLabel = 'Filtros',
  drawerTitle = 'Filtros',
  managedParamKeys,
  autoApplySectionIds = [],
}: CatalogFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isOpen, setIsOpen] = useState(false);

  const currentSelections = useMemo(
    () => getSelectionsFromSearchParams(sections, new URLSearchParams(searchParams.toString())),
    [sections, searchParams],
  );

  const [draftSelections, setDraftSelections] = useState<FilterSelections>(
    currentSelections,
  );
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() =>
    sections.reduce<Record<string, boolean>>((acc, section) => {
      acc[section.id] = true;
      return acc;
    }, {}),
  );

  useEffect(() => {
    setDraftSelections(currentSelections);
  }, [currentSelections]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  function applySelections(nextSelections: FilterSelections) {
    const params = new URLSearchParams(searchParams.toString());
    const keysToManage = managedParamKeys || sections.map((section) => section.paramKey);

    keysToManage.forEach((key) => {
      params.delete(key);
    });

    sections.forEach((section) => {
      const selectedValue = nextSelections[section.id];

      if (selectedValue) {
        params.set(section.paramKey, selectedValue);
      } else {
        params.delete(section.paramKey);
      }
    });

    params.delete('page');
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function handleDesktopSelect(sectionId: string, value: string) {
    const nextSelections = {
      ...currentSelections,
      [sectionId]: value,
    };

    applySelections(nextSelections);
  }

  function handleDraftSelect(sectionId: string, value: string) {
    const nextSelections = {
      ...draftSelections,
      [sectionId]: value,
    };

    setDraftSelections((prev) => ({
      ...prev,
      [sectionId]: value,
    }));

    if (autoApplySectionIds.includes(sectionId)) {
      applySelections(nextSelections);
    }
  }

  function clearDraftSelections() {
    const clearedSelections = sections.reduce<FilterSelections>((acc, section) => {
      acc[section.id] = '';
      return acc;
    }, {});

    setDraftSelections(clearedSelections);
  }

  function applyDraftSelections() {
    applySelections(draftSelections);
    setIsOpen(false);
  }

  function toggleSection(sectionId: string) {
    setOpenSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  }

  if (sections.length === 0) {
    return null;
  }

  return (
    <>
      <div className={styles.mobileTrigger}>
        <button
          type="button"
          className={styles.filterButton}
          onClick={() => setIsOpen(true)}
        >
          {mobileButtonLabel}
        </button>
      </div>

      <aside className={styles.desktopSidebar}>
        <h2 className={styles.sidebarTitle}>{drawerTitle}</h2>
        {sections.map((section) => (
          <section key={section.id} className={styles.desktopSection}>
            <h3 className={styles.sectionTitle}>{section.title}</h3>
            <div className={styles.options}>
              <button
                type="button"
                className={`${styles.optionButton} ${currentSelections[section.id] ? '' : styles.active}`}
                onClick={() => handleDesktopSelect(section.id, '')}
              >
                {section.allLabel || 'Todas'}
              </button>
              {section.options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`${styles.optionButton} ${currentSelections[section.id] === option.value ? styles.active : ''}`}
                  onClick={() => handleDesktopSelect(section.id, option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>
        ))}
      </aside>

      {isOpen && (
        <div className={styles.drawerRoot}>
          <div className={styles.drawerPanel}>
            <header className={styles.drawerHeader}>
              <h2>{drawerTitle}</h2>
              <button
                type="button"
                className={styles.closeButton}
                aria-label="Fechar"
                onClick={() => setIsOpen(false)}
              >
                ×
              </button>
            </header>

            <div className={styles.drawerContent}>
              {sections.map((section) => (
                <section key={section.id} className={styles.drawerSection}>
                  <button
                    type="button"
                    className={styles.drawerSectionToggle}
                    onClick={() => toggleSection(section.id)}
                  >
                    <span>{section.title}</span>
                    <span className={styles.chevron}>
                      {openSections[section.id] ? '▾' : '▸'}
                    </span>
                  </button>

                  {openSections[section.id] && (
                    <div className={styles.drawerOptions}>
                      <button
                        type="button"
                        className={`${styles.optionButton} ${draftSelections[section.id] ? '' : styles.active}`}
                        onClick={() => handleDraftSelect(section.id, '')}
                      >
                        {section.allLabel || 'Todas'}
                      </button>
                      {section.options.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={`${styles.optionButton} ${draftSelections[section.id] === option.value ? styles.active : ''}`}
                          onClick={() => handleDraftSelect(section.id, option.value)}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>

            <footer className={styles.drawerFooter}>
              <button
                type="button"
                className={styles.clearButton}
                onClick={clearDraftSelections}
              >
                Limpar
              </button>
              <button
                type="button"
                className={styles.applyButton}
                onClick={applyDraftSelections}
              >
                Aplicar
              </button>
            </footer>
          </div>

          <button
            type="button"
            className={styles.backdrop}
            aria-label="Fechar filtros"
            onClick={() => setIsOpen(false)}
          />
        </div>
      )}
    </>
  );
}
