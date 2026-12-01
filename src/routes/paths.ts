export const routes = {
  home: '/',
  publicHome: '/welcome',
  privacy: '/privacy',
  terms: '/terms',
  signIn: '/signin',
  register: '/register',
  forgotPassword: '/forgot-password',
  verifyEmail: '/verify-email',
  resetPassword: '/reset-password',
  acceptInvitation: '/accept-invitation',
  screenings: '/screenings',
  screening: '/screening',
  newScreening: '/screening/new',
  notFound: '*',
} as const;

export const publicPaths: string[] = [
  routes.publicHome,
  routes.privacy,
  routes.terms,
  routes.signIn,
  routes.register,
  routes.forgotPassword,
  routes.verifyEmail,
  routes.resetPassword,
];

export function screeningDetailRoute(screeningId: string): string {
  return `${routes.screening}/${encodeURIComponent(screeningId)}`;
}
