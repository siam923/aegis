import NextAuth, { type DefaultSession } from "next-auth";
import type { DefaultJWT } from "next-auth/jwt";
import Credentials from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { handleApiRequest } from "@/api/api-handler";
import { authConfig } from "./auth.config";

// User roles from backend model
export type UserRole = 'customer' | 'superadmin';

// Auth response from backend
export interface AuthResponse {
  user: {
    _id?: string;
    id?: string;
    email: string;
    name: string;
    phone?: string;
    roles?: UserRole[];
    image?: string;
  };
  token: string;
  refreshToken: string;
}

// Extend NextAuth types (Auth.js v5)
declare module "next-auth" {
  interface Session extends DefaultSession {
    user: {
      id: string;
      roles?: UserRole[];
      phone?: string;
    } & DefaultSession["user"];
    accessToken?: string;
    refreshToken?: string;
    roles?: UserRole[];
  }

  interface User {
    id?: string;
    email?: string | null;
    name?: string | null;
    image?: string | null;
    roles?: UserRole[];
    phone?: string;
    accessToken?: string;
    refreshToken?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT extends DefaultJWT {
    sub?: string;
    email?: string;
    name?: string;
    roles?: UserRole[];
    phone?: string;
    image?: string;
    accessToken?: string;
    refreshToken?: string;
  }
}

export const {
  handlers: { GET, POST },
  auth,
  signIn,
  signOut,
} = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const { email, password } = credentials as {
          email: string;
          password: string;
        };
        try {
          const response = await handleApiRequest<{ success: boolean; data: { _id: string; name: string; email: string; phone?: string; roles: string[]; token: string } }>(
            "POST",
            "/api/auth/login",
            {
              body: { email, password },
            },
          );

          const { _id, name, email: userEmail, phone, roles, token } = response.data;
          console.log("User logged in", response.data);

          if (!_id) {
            throw new Error("User not found.");
          }

          // Return User object with extra fields for jwt callback
          return {
            id: _id,
            email: userEmail,
            name: name,
            image: undefined,
            roles: roles as UserRole[],
            phone: phone,
            accessToken: token,
            refreshToken: undefined,
          };
        } catch (error) {
          console.error("Error during user authorization:", error);
          return null;
        }
      },
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  callbacks: {
    async jwt({ token, user, account, trigger, session }) {
      // Initial sign in - OAuth providers (like Google)
      if (account?.provider === "google") {
        try {
          const data = await handleApiRequest<{
            user: {
              _id: string;
              email: string;
              name: string;
              roles?: UserRole[];
              phone?: string;
              image?: string;
            };
            access_token: string;
            refresh_token: string;
          }>("POST", "/api/v1/auth/oauth-login", {
            body: {
              email: user?.email,
              name: user?.name,
              provider: account.provider,
              providerAccountId: account.providerAccountId,
              image: user?.image,
            },
          });

          token.sub = data.user._id;
          token.email = data.user.email;
          token.name = data.user.name;
          token.roles = data.user.roles || ['customer'];
          token.phone = data.user.phone;
          token.accessToken = data.access_token;
          token.refreshToken = data.refresh_token;
          if (data.user.image) token.image = data.user.image;
        } catch (error) {
          console.error("OAuth backend authentication error:", error);
          return token;
        }
      }
      // Initial sign in - Credentials provider
      else if (user) {
        token.sub = user.id;
        token.email = user.email ?? undefined;
        token.name = user.name ?? undefined;
        token.roles = user.roles || ['customer'];
        token.phone = user.phone;
        token.accessToken = user.accessToken;
        token.refreshToken = user.refreshToken;
        if (user.image) token.image = user.image;
      }

      // Handle session updates
      if (trigger === "update" && session) {
        const sUser = session.user || {};

        if (typeof sUser.name !== "undefined") token.name = sUser.name;
        if (typeof sUser.email !== "undefined") token.email = sUser.email;
        if (typeof sUser.id !== "undefined") token.sub = sUser.id;

        const nextPhone =
          typeof sUser.phone !== "undefined" ? sUser.phone : session.phone;
        if (typeof nextPhone !== "undefined") token.phone = nextPhone;

        const nextRoles =
          typeof sUser.roles !== "undefined" ? sUser.roles : session.roles;
        if (typeof nextRoles !== "undefined") token.roles = nextRoles;

        if (typeof sUser.image !== "undefined") token.image = sUser.image;

        if (typeof session.accessToken !== "undefined") {
          token.accessToken = session.accessToken;
        }
        if (typeof session.refreshToken !== "undefined") {
          token.refreshToken = session.refreshToken;
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user.id = token.sub!;
        session.user.email = token.email!;
        session.user.name = token.name!;
        session.user.roles = token.roles || ['customer'];
        session.user.phone = token.phone;
        if (token.image) session.user.image = token.image;
        session.accessToken = token.accessToken;
        session.refreshToken = token.refreshToken;
        session.roles = token.roles || ['customer'];
      }

      return session;
    },
  },
});
