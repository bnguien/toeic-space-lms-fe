import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { httpClient } from "@/services/http";
import {
  instantMeetings,
  meetingKey,
  meetingProblem,
  type InstantMeetingDto,
} from "../api/instantMeetings";

export function useInstantMeeting(userId: string, classId: string) {
  const client = useQueryClient();
  const queryKey = meetingKey(userId, classId);
  const api = instantMeetings(httpClient, classId);
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [userId, classId],
  );
  const active = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        return await api.active(signal);
      } catch (error) {
        if (!signal.aborted && meetingProblem(error).denied) {
          request.current?.abort();
          client.setQueryData(queryKey, null);
        }
        throw error;
      }
    },
    retry: false,
    gcTime: 0,
    refetchInterval: 30000,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
  const mutation = useMutation({
    retry: false,
    gcTime: 0,
    networkMode: "always",
    mutationFn: async ({ id, signal }: { id?: string; signal: AbortSignal }) => {
      signal.throwIfAborted();
      return id ? api.end(id, signal) : api.start(signal);
    },
  });
  async function run(id?: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    try {
      const original = client.getQueryCache().find({ queryKey });
      const result = await mutation.mutateAsync({ id, signal });
      signal.throwIfAborted();
      if (!original || client.getQueryCache().find({ queryKey }) !== original) return;
      // Discard a GET started before the mutation, even if its transport ignores cancellation.
      await client.cancelQueries({ queryKey });
      signal.throwIfAborted();
      const current = client.getQueryData<InstantMeetingDto | null>(queryKey);
      if (
        current &&
        current.id !== result.id &&
        (id || Date.parse(current.createdAt) >= Date.parse(result.createdAt))
      ) {
        void client.invalidateQueries({ queryKey });
        return id ? result : undefined;
      }
      client.setQueryData(queryKey, id ? null : result);
      return result;
    } catch (error) {
      if (signal.aborted) return;
      const problem = meetingProblem(error);
      if (problem.denied && !problem.reconnect) client.setQueryData(queryKey, null);
      if (!problem.pending) await client.invalidateQueries({ queryKey });
      if (!signal.aborted) throw error;
    } finally {
      request.current = null;
    }
  }
  return { active, room: active.data, run };
}
