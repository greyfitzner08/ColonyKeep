"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CaseQueueSearch } from "@/components/cases/case-queue-search";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createClient } from "@/lib/supabase/client";
import { cn, formatDateTime } from "@/lib/utils";
import { VOLUNTEER_ROLES } from "@/lib/constants";
import {
  birthdayDisplayName,
  birthdaysWithinDays,
  upcomingBirthdayLabel,
  type BirthdayPerson,
} from "@/lib/team-feed/birthdays";
import { BirthdayCalendarDialog } from "@/components/team/birthday-calendar-dialog";
import { filterTeamFeedPosts } from "@/lib/team-feed/search";
import type { TeamAnnouncement, Profile, TeamAnnouncementReaction, UserRole } from "@/lib/types";
import type { FeedAudience } from "@/lib/team-feed/visibility";
import {
  TEAM_FEED_REACTION_EMOJIS,
  normalizeTeamFeedReactions,
  reactionGroupsForViewer,
} from "@/lib/team-feed/reactions";
import { sortTrapTeams } from "@/lib/trap-teams/sort-teams";
import {
  Pin,
  Cake,
  MessageCircle,
  Pencil,
  Trash2,
  X,
  Check,
  Users,
  Globe,
  Send,
  CalendarDays,
  Loader2,
  SmilePlus,
} from "lucide-react";

const FEED_PAGE_SIZE = 25;

const PLATFORM_ROLES: { value: UserRole; label: string }[] = [
  { value: "admin", label: "Administrators" },
  { value: "tnvr_team", label: "TNVR Team" },
  { value: "volunteer", label: "Volunteers (platform role)" },
];

interface TrapTeamOption {
  id: string;
  name: string;
}

interface TeamFeedProps {
  announcements: TeamAnnouncement[];
  profile: Profile | null;
  birthdayPeople: BirthdayPerson[];
  trapTeams: TrapTeamOption[];
  canCopyBirthdayEmails?: boolean;
}

function audienceLabel(post: TeamAnnouncement): string {
  const audience = (post.audience ?? "all") as FeedAudience;
  if (audience === "all") return "Everyone";
  if (audience === "team") {
    const ids = post.team_ids?.length ? post.team_ids : post.team_id ? [post.team_id] : [];
    if (ids.length > 1) return `${ids.length} trap teams`;
    return post.team_name ?? "Specific team";
  }
  if (audience === "roles") {
    const count = post.view_roles?.length ?? 0;
    return count === 0 ? "Selected roles" : `${count} role${count === 1 ? "" : "s"}`;
  }
  return "Everyone";
}

function postTeamNames(post: TeamAnnouncement, trapTeams: TrapTeamOption[]): string[] {
  const ids = post.team_ids?.length ? post.team_ids : post.team_id ? [post.team_id] : [];
  if (ids.length === 0) return post.team_name ? [post.team_name] : [];
  return ids.map((id) => trapTeams.find((team) => team.id === id)?.name ?? id);
}

export function TeamFeed({
  announcements: initial,
  profile,
  birthdayPeople,
  trapTeams,
  canCopyBirthdayEmails = false,
}: TeamFeedProps) {
  const router = useRouter();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState<FeedAudience>("all");
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>(
    profile?.team_id ? [profile.team_id] : []
  );
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [commentTexts, setCommentTexts] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reactionOverrides, setReactionOverrides] = useState<
    Record<string, TeamAnnouncementReaction[]>
  >({});
  const [reactingId, setReactingId] = useState<string | null>(null);
  const [pickerOpenId, setPickerOpenId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(FEED_PAGE_SIZE);

  const birthdaysSoon = useMemo(() => birthdaysWithinDays(birthdayPeople, 7), [birthdayPeople]);
  const sortedTrapTeams = useMemo(() => sortTrapTeams(trapTeams), [trapTeams]);
  const filteredPosts = useMemo(
    () => filterTeamFeedPosts(initial, searchQuery),
    [initial, searchQuery]
  );
  const visiblePosts = useMemo(
    () => filteredPosts.slice(0, visibleCount),
    [filteredPosts, visibleCount]
  );
  const hasMorePosts = visibleCount < filteredPosts.length;
  const isSearching = Boolean(searchQuery.trim());

  useEffect(() => {
    setVisibleCount(FEED_PAGE_SIZE);
  }, [searchQuery, initial.length]);

  function reactionsForPost(post: TeamAnnouncement) {
    return reactionOverrides[post.id] ?? normalizeTeamFeedReactions(post.reactions);
  }

  function toggleRole(role: string) {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  }

  function toggleTeam(teamId: string) {
    setSelectedTeamIds((prev) =>
      prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]
    );
  }

  async function postAnnouncement() {
    if (!message.trim() || !profile) return;
    if (audience === "team" && selectedTeamIds.length === 0) return;
    if (audience === "roles" && selectedRoles.length === 0) return;

    const teamNames = selectedTeamIds
      .map((id) => sortedTrapTeams.find((team) => team.id === id)?.name)
      .filter(Boolean) as string[];

    const supabase = createClient();
    await supabase.from("team_announcements").insert({
      message,
      audience,
      view_roles: audience === "roles" ? selectedRoles : [],
      team_id: audience === "team" ? (selectedTeamIds[0] ?? null) : null,
      team_ids: audience === "team" ? selectedTeamIds : [],
      team_name: audience === "team" ? (teamNames.join(", ") || null) : null,
      author_email: profile.email,
      author_name: profile.full_name ?? profile.email,
    });
    setMessage("");
    setAudience("all");
    setSelectedRoles([]);
    setSelectedTeamIds(profile?.team_id ? [profile.team_id] : []);
    router.refresh();
  }

  async function saveEdit(postId: string) {
    if (!editText.trim() || !profile || savingEdit) return;
    setSavingEdit(true);
    setActionError(null);
    try {
      const response = await fetch(`/api/team-feed/posts/${postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: editText.trim() }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        setActionError(result?.error ?? "Unable to save your edit.");
        return;
      }
      setEditingId(null);
      setEditText("");
      router.refresh();
    } catch {
      setActionError("Network error — check your connection and try again.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function deletePost(postId: string) {
    if (!profile || deletingId) return;
    if (!confirm("Delete this post? This cannot be undone.")) return;

    setDeletingId(postId);
    setActionError(null);
    try {
      const response = await fetch(`/api/team-feed/posts/${postId}`, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        setActionError(result?.error ?? "Unable to delete this post.");
        return;
      }

      if (editingId === postId) {
        setEditingId(null);
        setEditText("");
      }
      router.refresh();
    } catch {
      setActionError("Network error — check your connection and try again.");
    } finally {
      setDeletingId(null);
    }
  }

  async function addComment(announcementId: string) {
    const text = commentTexts[announcementId];
    if (!text?.trim() || !profile) return;
    const supabase = createClient();
    const announcement = initial.find((a) => a.id === announcementId);
    if (!announcement) return;

    const comments = [
      ...(announcement.comments ?? []),
      {
        author_email: profile.email,
        author_name: profile.full_name ?? profile.email,
        text,
        created_at: new Date().toISOString(),
      },
    ];
    await supabase.from("team_announcements").update({ comments }).eq("id", announcementId);
    setCommentTexts({ ...commentTexts, [announcementId]: "" });
    router.refresh();
  }

  async function toggleReaction(postId: string, emoji: string) {
    if (!profile || reactingId) return;
    setReactingId(postId);
    setActionError(null);
    setPickerOpenId(null);
    try {
      const response = await fetch(`/api/team-feed/posts/${postId}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        setActionError(result?.error ?? "Unable to update reaction.");
        return;
      }
      if (Array.isArray(result?.reactions)) {
        setReactionOverrides((current) => ({
          ...current,
          [postId]: normalizeTeamFeedReactions(result.reactions),
        }));
      }
      router.refresh();
    } catch {
      setActionError("Network error — check your connection and try again.");
    } finally {
      setReactingId(null);
    }
  }

  const canPost =
    message.trim().length > 0 &&
    (audience !== "team" || selectedTeamIds.length > 0) &&
    (audience !== "roles" || selectedRoles.length > 0);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      {birthdayPeople.length > 0 && (
        <>
          {birthdaysSoon.length > 0 && (
            <div className="flex items-center gap-2 rounded-md border border-highlight-border bg-highlight-muted/50 px-3 py-1.5 text-sm text-highlight-muted-foreground">
              <Cake className="h-4 w-4 shrink-0 text-highlight-foreground" />
              <p className="min-w-0 flex-1 leading-snug">
                <span className="font-medium">Birthdays this week:</span>{" "}
                {birthdaysSoon
                  .map(
                    (person) =>
                      `${birthdayDisplayName(person)} (${upcomingBirthdayLabel(person.birthday)})`
                  )
                  .join(" · ")}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 shrink-0 gap-1 px-2 text-highlight-muted-foreground hover:bg-highlight-muted/80 hover:text-highlight-muted-foreground"
                onClick={() => setCalendarOpen(true)}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Calendar
              </Button>
            </div>
          )}

          {birthdaysSoon.length === 0 && (
            <div className="flex items-center justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-muted-foreground hover:text-foreground"
                onClick={() => setCalendarOpen(true)}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Birthday calendar
              </Button>
            </div>
          )}

          <BirthdayCalendarDialog
            open={calendarOpen}
            onOpenChange={setCalendarOpen}
            people={birthdayPeople}
            canCopyEmails={canCopyBirthdayEmails}
          />
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">New post</CardTitle>
          <CardDescription>Share updates, wins, and milestones with your chosen audience.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="feed-message">Message</Label>
            <Textarea
              id="feed-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What's happening with the team?"
              rows={4}
              className="resize-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Audience</Label>
              <Select value={audience} onValueChange={(v) => setAudience(v as FeedAudience)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Everyone on the platform</SelectItem>
                  <SelectItem value="team">One or more trap teams</SelectItem>
                  <SelectItem value="roles">Specific roles</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {audience === "team" && (
            <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
              <p className="text-sm font-medium">Trap teams</p>
              <div className="grid gap-2 sm:grid-cols-2 max-h-52 overflow-y-auto pr-1">
                {sortedTrapTeams.map((team) => (
                  <label
                    key={team.id}
                    htmlFor={`team-${team.id}`}
                    className="flex items-center gap-2 rounded-md border bg-background px-3 py-2 cursor-pointer"
                  >
                    <Checkbox
                      id={`team-${team.id}`}
                      checked={selectedTeamIds.includes(team.id)}
                      onCheckedChange={() => toggleTeam(team.id)}
                    />
                    <span className="text-sm">{team.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {audience === "roles" && (
            <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
              <div>
                <p className="text-sm font-medium mb-3">Platform roles</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {PLATFORM_ROLES.map((role) => (
                    <label
                      key={role.value}
                      htmlFor={`platform-${role.value}`}
                      className="flex items-center gap-2 rounded-md border bg-background px-3 py-2 cursor-pointer"
                    >
                      <Checkbox
                        id={`platform-${role.value}`}
                        checked={selectedRoles.includes(role.value)}
                        onCheckedChange={() => toggleRole(role.value)}
                      />
                      <span className="text-sm">{role.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm font-medium mb-3">Volunteer interests</p>
                <div className="grid gap-2 sm:grid-cols-2 max-h-52 overflow-y-auto pr-1">
                  {VOLUNTEER_ROLES.map((role) => (
                    <label
                      key={role.value}
                      htmlFor={`volunteer-${role.value}`}
                      className="flex items-center gap-2 rounded-md border bg-background px-3 py-2 cursor-pointer"
                    >
                      <Checkbox
                        id={`volunteer-${role.value}`}
                        checked={selectedRoles.includes(role.value)}
                        onCheckedChange={() => toggleRole(role.value)}
                      />
                      <span className="text-sm">{role.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end border-t pt-4">
            <Button onClick={postAnnouncement} disabled={!canPost} className="gap-2">
              <Send className="h-4 w-4" />
              Post to feed
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {actionError ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {actionError}
          </p>
        ) : null}

        {initial.length > 0 ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <CaseQueueSearch
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search posts, authors, comments…"
              className="w-full sm:max-w-md"
            />
            {isSearching ? (
              <p className="text-sm text-muted-foreground shrink-0">
                {filteredPosts.length} match{filteredPosts.length === 1 ? "" : "es"}
              </p>
            ) : null}
          </div>
        ) : null}

        {initial.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No posts yet. Be the first to share something with the team!
            </CardContent>
          </Card>
        )}

        {initial.length > 0 && filteredPosts.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No posts match “{searchQuery.trim()}”.
            </CardContent>
          </Card>
        )}

        {visiblePosts.map((post) => {
          const isAuthor =
            Boolean(profile?.email) &&
            profile!.email.toLowerCase() === (post.author_email ?? "").toLowerCase();
          const isAdmin = profile?.role === "admin";
          const canEdit = isAuthor && !post.is_birthday;
          const canDelete = isAdmin || isAuthor;
          const isEditing = editingId === post.id;
          const postAudience = (post.audience ?? "all") as FeedAudience;

          return (
            <Card
              key={post.id}
              className={post.pinned ? "border-primary shadow-sm" : post.is_birthday ? "border-highlight-border bg-highlight-muted/50" : ""}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {post.pinned && <Pin className="h-4 w-4 text-primary shrink-0" />}
                      {post.is_birthday && <Cake className="h-4 w-4 text-highlight-foreground shrink-0" />}
                      <span className="font-semibold text-sm">{post.author_name}</span>
                      <span className="text-xs text-muted-foreground">{formatDateTime(post.created_at)}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="outline" className="text-xs gap-1">
                        {postAudience === "all" ? (
                          <Globe className="h-3 w-3" />
                        ) : (
                          <Users className="h-3 w-3" />
                        )}
                        {audienceLabel(post)}
                      </Badge>
                      {post.team_name && postAudience === "team" && postTeamNames(post, trapTeams).length <= 1 && (
                        <Badge variant="secondary" className="text-xs">{post.team_name}</Badge>
                      )}
                      {postAudience === "team" && postTeamNames(post, trapTeams).length > 1 &&
                        postTeamNames(post, trapTeams).map((name) => (
                          <Badge key={name} variant="secondary" className="text-xs">
                            {name}
                          </Badge>
                        ))}
                    </div>
                  </div>
                  {(canEdit || canDelete) && !isEditing && (
                    <div className="flex shrink-0 items-center">
                      {canEdit && (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            setActionError(null);
                            setEditingId(post.id);
                            setEditText(post.message);
                          }}
                          aria-label="Edit post"
                          title="Edit your post"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive"
                          disabled={deletingId === post.id}
                          onClick={() => void deletePost(post.id)}
                          aria-label="Delete post"
                          title={isAuthor ? "Delete your post" : "Delete post"}
                        >
                          {deletingId === post.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {isEditing ? (
                  <div className="space-y-3">
                    <Textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      rows={4}
                      disabled={savingEdit}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={savingEdit || !editText.trim()}
                        onClick={() => void saveEdit(post.id)}
                      >
                        {savingEdit ? (
                          <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="mr-1 h-4 w-4" />
                        )}
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={savingEdit}
                        onClick={() => {
                          setEditingId(null);
                          setEditText("");
                          setActionError(null);
                        }}
                      >
                        <X className="h-4 w-4 mr-1" />
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{post.message}</p>
                )}

                {postAudience === "roles" && (post.view_roles?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {post.view_roles.map((role) => (
                      <Badge key={role} variant="secondary" className="text-xs font-normal">
                        {VOLUNTEER_ROLES.find((r) => r.value === role)?.label ??
                          PLATFORM_ROLES.find((r) => r.value === role)?.label ??
                          role}
                      </Badge>
                    ))}
                  </div>
                )}

                {(() => {
                  const reactions = reactionsForPost(post);
                  const groups = reactionGroupsForViewer(reactions, profile?.email);
                  const pickerOpen = pickerOpenId === post.id;
                  return (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {groups.map((group) => (
                          <button
                            key={group.emoji}
                            type="button"
                            disabled={!profile || reactingId === post.id}
                            title={group.names.join(", ")}
                            onClick={() => void toggleReaction(post.id, group.emoji)}
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-sm transition-colors",
                              group.reactedByMe
                                ? "border-primary/40 bg-primary/10"
                                : "border-border bg-background hover:bg-muted"
                            )}
                          >
                            <span aria-hidden>{group.emoji}</span>
                            <span className="text-xs font-medium text-muted-foreground">
                              {group.count}
                            </span>
                          </button>
                        ))}
                        <div className="relative">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 gap-1 px-2"
                            disabled={!profile || reactingId === post.id}
                            aria-label="Add reaction"
                            aria-expanded={pickerOpen}
                            onClick={() =>
                              setPickerOpenId((current) => (current === post.id ? null : post.id))
                            }
                          >
                            {reactingId === post.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <SmilePlus className="h-4 w-4" />
                            )}
                            React
                          </Button>
                          {pickerOpen ? (
                            <div className="absolute left-0 top-full z-20 mt-1 flex flex-wrap gap-1 rounded-lg border bg-popover p-2 shadow-md">
                              {TEAM_FEED_REACTION_EMOJIS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  className="flex h-9 w-9 items-center justify-center rounded-md text-lg hover:bg-muted"
                                  onClick={() => void toggleReaction(post.id, emoji)}
                                  aria-label={`React with ${emoji}`}
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {(post.comments ?? []).length > 0 && (
                  <div className="space-y-2 rounded-lg bg-muted/40 p-3">
                    {(post.comments ?? []).map((comment, i) => (
                      <div key={i} className="text-sm">
                        <p className="font-medium text-xs text-muted-foreground">{comment.author_name}</p>
                        <p className="whitespace-pre-wrap">{comment.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-end">
                  <Textarea
                    value={commentTexts[post.id] ?? ""}
                    onChange={(e) => setCommentTexts({ ...commentTexts, [post.id]: e.target.value })}
                    placeholder="Write a comment..."
                    rows={2}
                    className="min-h-[2.5rem] resize-y text-sm"
                  />
                  <Button
                    size="icon"
                    variant="outline"
                    className="shrink-0 self-end"
                    onClick={() => void addComment(post.id)}
                    aria-label="Post comment"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {hasMorePosts ? (
          <div className="flex justify-center pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setVisibleCount((count) => count + FEED_PAGE_SIZE)}
            >
              Load more
              <span className="ml-1.5 text-muted-foreground">
                ({filteredPosts.length - visibleCount} remaining)
              </span>
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
