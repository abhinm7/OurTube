import { NextResponse } from "next/server";
import {
  USER_COOKIE_NAME,
  createUserSessionToken,
  normalizePhone,
  verifyPassword,
} from "@/lib/auth";
import {
  dbFindUserByPhone,
  isDatabaseConfigured,
  toPublicUser,
} from "@/lib/db";

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 500 }
    );
  }

  try {
    const body = (await request.json()) as {
      phone?: string;
      password?: string;
    };

    const phone = normalizePhone(body.phone ?? "");
    const password = body.password ?? "";

    if (!phone || !password) {
      return NextResponse.json(
        { error: "Phone number and password are required." },
        { status: 400 }
      );
    }

    const user = await dbFindUserByPhone(phone);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid phone number or password." },
        { status: 401 }
      );
    }

    const token = createUserSessionToken(user.id);
    const response = NextResponse.json({ user: toPublicUser(user) });
    response.cookies.set(USER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Invalid login payload." },
      { status: 400 }
    );
  }
}
