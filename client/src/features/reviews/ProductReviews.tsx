import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import type { ApiSuccess, ReviewItem } from '../../lib/types';
import { useAuthStore } from '../auth/authStore';

interface ProductReviewsProps {
  productId: string;
}

export function ProductReviews({ productId }: ProductReviewsProps) {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const reviewsQuery = useQuery({
    queryKey: ['reviews', productId],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ reviews: ReviewItem[] }>>(
        `/products/${productId}/reviews`
      );
      return res.data.data.reviews;
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<ApiSuccess<unknown>>(`/products/${productId}/reviews`, {
        rating,
        comment,
      });
      return res.data.data;
    },
    onSuccess: async () => {
      setComment('');
      setRating(5);
      pushToast('Thank you! Your verified review has been posted.', 'success');
      await queryClient.invalidateQueries({ queryKey: ['reviews', productId] });
      await queryClient.invalidateQueries({ queryKey: ['product'] });
    },
    onError: (err) => {
      pushToast(getApiErrorMessage(err), 'error');
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitMutation.mutate();
  };

  return (
    <section className="space-y-6 border-t border-slate-200 pt-10">
      <h2 className="text-xl font-bold text-slate-900">Verified Reviews</h2>

      {user && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900">
            Write a Verified-Buyer Review
          </h3>
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setRating(num)}
                aria-label={`Rate ${num} stars`}
                className="p-1"
              >
                <Star
                  className={`h-5 w-5 ${
                    num <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            minLength={5}
            required
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share your experience with this product (available after delivery)..."
            className="w-full rounded-xl border border-[#BAE7E0] p-3 text-sm outline-none focus:border-[#0F2E2A]"
          />
          <button
            type="submit"
            disabled={submitMutation.isPending}
            className="rounded-xl bg-[#BAE7E0] px-5 py-2.5 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5] disabled:opacity-50"
          >
            {submitMutation.isPending ? 'Submitting...' : 'Submit Review'}
          </button>
        </form>
      )}

      <div className="space-y-4">
        {reviewsQuery.data?.length === 0 ? (
          <p className="text-sm text-slate-500">
            No reviews yet. Be the first verified buyer to review this product.
          </p>
        ) : (
          reviewsQuery.data?.map((rev) => {
            const reviewerName =
              typeof rev.userId === 'object' ? rev.userId.name : 'Verified Buyer';
            return (
              <div
                key={rev._id}
                className="rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">
                    {reviewerName}
                  </span>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="h-4 w-4 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                </div>
                <p className="text-sm text-slate-600">{rev.comment}</p>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
