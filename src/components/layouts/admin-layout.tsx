import type { ReactNode } from 'react';
import { SectionLayout } from '@/components/section-nav';

export function AdminLayout({ children }: { children: ReactNode }) {
    return (
        <SectionLayout
            title="Administration"
            subtitle="Gestion de la plateforme & conciergerie"
            workspace="admin"
            cta={{
                label: 'Ajouter un logement',
                href: '/admin/logements/nouveau',
            }}
            sections={[
                {
                    heading: 'Pilotage',
                    links: [
                        {
                            label: 'Tableau de bord',
                            href: '/admin',
                            exact: true,
                            icon: 'dashboard',
                        },
                    ],
                },
                {
                    heading: 'Gestions',
                    links: [
                        {
                            label: 'Propriétaires',
                            href: '/admin/proprietaires',
                            icon: 'users',
                        },
                        {
                            label: 'Logements en gestion',
                            href: '/admin/logements',
                            excludePaths: ['/admin/logements/nouveau'],
                            icon: 'home',
                        },
                        {
                            label: 'Signalements d’annonces',
                            href: '/admin/signalements',
                            icon: 'shield',
                        },
                        {
                            label: 'Ajouter un logement',
                            href: '/admin/logements/nouveau',
                            exact: true,
                            icon: 'plus',
                        },
                        {
                            label: 'Réservations',
                            href: '/admin/reservations',
                            icon: 'calendar',
                        },
                        {
                            label: 'Visites de logements',
                            href: '/admin/visites',
                            icon: 'map-pin',
                        },
                        {
                            label: 'Messages & Conciergerie',
                            href: '/admin/messages',
                            icon: 'message',
                        },
                        {
                            label: 'Tous les utilisateurs',
                            href: '/admin/utilisateurs',
                            icon: 'shield',
                        },
                    ],
                },
                {
                    heading: 'Référentiels',
                    links: [
                        {
                            label: 'Pays',
                            href: '/admin/pays',
                            icon: 'globe',
                        },
                        {
                            label: 'Villes',
                            href: '/admin/villes',
                            icon: 'map-pin',
                        },
                        {
                            label: 'Équipements',
                            href: '/admin/equipements',
                            icon: 'sparkles',
                        },
                        {
                            label: 'Types de logement',
                            href: '/admin/types-de-logement',
                            icon: 'tag',
                        },
                    ],
                },
                {
                    heading: 'Configuration',
                    links: [
                        {
                            label: 'Paramètres de location',
                            href: '/admin/parametres',
                            icon: 'settings',
                        },
                        {
                            label: 'Moyens de paiement',
                            href: '/admin/paiements',
                            icon: 'settings',
                        },
                        {
                            label: 'Paramètres SEO',
                            href: '/admin/seo',
                            icon: 'globe',
                        },
                        {
                            label: 'Mode Maintenance',
                            href: '/admin/maintenance',
                            icon: 'shield',
                        },
                    ],
                },
            ]}
        >
            {children}
        </SectionLayout>
    );
}
