import { createApi } from '@reduxjs/toolkit/query/react';
import { publicBoard, previewRequest } from '../services/publicBoard';
import API from '../services/api';

export const portal = createApi({
  reducerPath: 'portal',
  baseQuery: async (request, { signal }) => {
    try {
      const options = typeof request === 'string' ? { url: request } : request;
      if (publicBoard && !options.publicRead && !options.url.startsWith('/career/'))
        return { error: { message: 'Accounts are disabled in this preview.' } };
      const { data } = publicBoard
        ? await previewRequest(options, signal)
        : await API.request({ ...options, signal });
      if (
        options.url === '/jobs' &&
        options.params &&
        (!Array.isArray(data.items) || !Number.isInteger(data.total))
      ) {
        return { error: { message: 'The job board needs an updated server. Please retry later.' } };
      }
      return { data };
    } catch (error) {
      const { status, data } = error.response || {};
      const message =
        data?.errors?.find((e) => e.message !== 'Invalid value')?.message ||
        (status === 429 ? 'Too many attempts. Try again later.' : data?.message) ||
        'Could not reach the server. Check your connection and retry.';
      return { error: { status, message } };
    }
  },
  tagTypes: [
    'Practice',
    'Community',
    'Jobs',
    'Saved',
    'Applications',
    'Account',
    'Hiring',
    'Alerts',
    'Email',
    'Tracker',
  ],
  refetchOnMountOrArgChange: true,
  refetchOnReconnect: true,
  refetchOnFocus: true,
  endpoints: (build) => ({
    ops: build.query({ query: () => '/community/ops', providesTags: ['Community'] }),
    outcomes: build.query({
      query: (id) => '/community/outcomes/' + id,
      providesTags: ['Community'],
    }),
    community: build.mutation({
      query: ({ method, path, data }) => ({ url: '/community/' + path, method, data }),
      invalidatesTags: (_r, _e, arg) =>
        arg.method === 'patch' ? ['Community', 'Jobs'] : ['Community'],
    }),
    practice: build.query({ query: (id) => '/career/practice/' + id, providesTags: ['Practice'] }),
    setPractice: build.mutation({
      query: ({ id, completed }) => ({
        url: '/career/practice/' + id,
        method: 'put',
        data: { completed },
      }),
      async onQueryStarted({ id, completed }, { dispatch, queryFulfilled }) {
        const change = dispatch(
          portal.util.updateQueryData('practice', id, (draft) => {
            draft.completed = completed;
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          change.undo();
        }
      },
    }),
    insights: build.query({
      query: () => '/career/dashboard',
      providesTags: ['Jobs', 'Account', 'Tracker', 'Applications'],
    }),
    versions: build.query({
      query: () => '/resume/versions',
      providesTags: ['Account', 'Applications'],
    }),
    activate: build.mutation({
      query: (id) => ({ url: '/resume/versions/' + id, method: 'put' }),
      invalidatesTags: ['Account'],
    }),
    fit: build.query({ query: (id) => '/career/fit/' + id, providesTags: ['Account', 'Jobs'] }),
    push: build.query({ query: () => '/career/push', providesTags: ['Email'] }),
    setPush: build.mutation({
      query: (data) => ({ url: '/career/push', method: data ? 'put' : 'delete', data }),
      invalidatesTags: ['Email'],
    }),
    email: build.query({ query: () => '/email', providesTags: ['Email'] }),
    emailChange: build.mutation({
      query: ({ action, code, token }) => ({
        url: action === 'stop' ? '/email' : '/email/' + action,
        method: action === 'stop' ? 'delete' : 'post',
        data: { code, token },
        publicRead: action === 'unsubscribe',
      }),
      invalidatesTags: ['Email', 'Account'],
    }),
    alerts: build.query({ query: () => '/career/alerts', providesTags: ['Alerts'] }),
    tracker: build.query({ query: () => '/career/tracker', providesTags: ['Tracker'] }),
    alertChange: build.mutation({
      query: ({ id, method, params, through }) => ({
        data: method === 'patch' ? { through } : undefined,
        url: '/career/alerts' + (id ? '/' + id : ''),
        method,
        params,
      }),
      invalidatesTags: ['Alerts'],
    }),
    trackChange: build.mutation({
      query: ({ id, method, status }) => ({
        url: '/career/tracker/' + id,
        method,
        data: { status },
      }),
      invalidatesTags: ['Tracker'],
    }),
    me: build.query({ query: () => '/auth/me', providesTags: ['Account'] }),
    signIn: build.mutation({
      query: ({ signup, data }) => ({
        url: signup ? '/auth/register' : '/auth/login',
        method: 'post',
        data,
      }),
    }),
    profile: build.mutation({
      query: (data) => ({ url: '/auth/me', method: 'patch', data }),
      invalidatesTags: ['Account', 'Jobs'],
    }),
    resume: build.mutation({
      query: (data) => ({ url: '/resume/upload', method: 'post', data, timeout: 90000 }),
      invalidatesTags: ['Account'],
    }),
    jobs: build.query({
      query: (params) => ({ url: '/jobs', params, publicRead: true }),
      providesTags: ['Jobs'],
    }),
    job: build.query({
      query: (id) => ({ url: '/jobs/' + id, publicRead: true }),
      providesTags: ['Jobs'],
    }),
    saved: build.query({ query: () => '/jobs/saved', providesTags: ['Saved'] }),
    bookmark: build.mutation({
      query: ({ id, saved }) => ({
        url: '/jobs/' + id + '/save',
        method: saved ? 'delete' : 'put',
      }),
      invalidatesTags: ['Saved'],
    }),
    applications: build.query({ query: () => '/applications/my', providesTags: ['Applications'] }),
    apply: build.mutation({
      query: (jobId) => ({ url: '/applications', method: 'post', data: { jobId } }),
      invalidatesTags: ['Applications', 'Jobs'],
    }),
    postings: build.query({ query: () => '/jobs/myjobs', providesTags: ['Hiring'] }),
    stats: build.query({ query: () => '/jobs/stats', providesTags: ['Hiring'] }),
    publish: build.mutation({
      query: (data) => ({ url: '/jobs', method: 'post', data }),
      invalidatesTags: ['Hiring', 'Jobs'],
    }),
    changeJob: build.mutation({
      query: ({ id, status }) => ({ url: '/jobs/' + id, method: 'patch', data: { status } }),
      invalidatesTags: ['Hiring', 'Jobs'],
    }),
    applicants: build.query({ query: (id) => '/applications/job/' + id, providesTags: ['Hiring'] }),
    review: build.mutation({
      query: ({ id, ...data }) => ({ url: '/applications/' + id + '/status', method: 'put', data }),
      invalidatesTags: ['Hiring'],
    }),
  }),
});
