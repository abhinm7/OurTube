import { NextResponse } from "next/server";
import { getAuthenticatedUserId } from "@/lib/auth";
import {
  dbFindUserById,
  dbUpdateUserAvatar,
  isDatabaseConfigured,
  toPublicUser,
} from "@/lib/db";
import { deleteAvatarAsset, saveAvatarImage } from "@/lib/storage";

export async function POST(request: Request) {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 500 }
    );
  }

  try {
    const formData = await request.formData();
    const avatarEntry = formData.get("avatar");
    if (!(avatarEntry instanceof File) || avatarEntry.size === 0) {
      return NextResponse.json(
        { error: "Please select an image." },
        { status: 400 }
      );
    }
    if (avatarEntry.size > 4 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Profile picture must be under 4 MB." },
        { status: 400 }
      );
    }

    const existing = await dbFindUserById(userId);
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const saved = await saveAvatarImage(avatarEntry);
    const updated = await dbUpdateUserAvatar(
      userId,
      saved.avatarUrl,
      saved.avatarKey
    );
    if (existing.avatarKey) {
      await deleteAvatarAsset(existing.avatarKey);
    }

    return NextResponse.json({
      user: updated ? toPublicUser(updated) : null,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update profile picture.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
