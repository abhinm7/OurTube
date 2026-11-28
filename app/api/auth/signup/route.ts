import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  USER_COOKIE_NAME,
  createUserSessionToken,
  hashPassword,
  normalizePhone,
} from "@/lib/auth";
import {
  dbCreateUser,
  dbFindUserByPhone,
  isDatabaseConfigured,
  toPublicUser,
} from "@/lib/db";
import { saveAvatarImage } from "@/lib/storage";

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 500 }
    );
  }

  try {
    const formData = await request.formData();
    const firstName = String(formData.get("firstName") ?? "").trim();
    const lastName = String(formData.get("lastName") ?? "").trim();
    const rawPhone = String(formData.get("phone") ?? "");
    const password = String(formData.get("password") ?? "");
    const avatarEntry = formData.get("avatar");

    const phone = normalizePhone(rawPhone);

    if (!firstName || !lastName) {
      return NextResponse.json(
        { error: "First name and second name are required." },
        { status: 400 }
      );
    }

    if (phone.length < 7 || phone.length > 16) {
      return NextResponse.json(
        { error: "Please enter a valid phone number." },
        { status: 400 }
      );
    }

    if (password.length < 4) {
      return NextResponse.json(
        { error: "Password must be at least 4 characters." },
        { status: 400 }
      );
    }

    const existing = await dbFindUserByPhone(phone);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this phone number already exists." },
        { status: 409 }
      );
    }

    let avatarUrl: string | null = null;
    let avatarKey: string | null = null;
    if (avatarEntry instanceof File && avatarEntry.size > 0) {
      if (avatarEntry.size > 4 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Profile picture must be under 4 MB." },
          { status: 400 }
        );
      }
      const saved = await saveAvatarImage(avatarEntry);
      avatarUrl = saved.avatarUrl;
      avatarKey = saved.avatarKey;
    }

    const userRecord = await dbCreateUser({
      id: crypto.randomUUID().replace(/-/g, "").slice(0, 16),
      firstName,
      lastName,
      phone,
      passwordHash: hashPassword(password),
      avatarUrl,
      avatarKey,
    });

    const token = createUserSessionToken(userRecord.id);
    const response = NextResponse.json(
      { user: toPublicUser(userRecord) },
      { status: 201 }
    );
    response.cookies.set(USER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create account.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
