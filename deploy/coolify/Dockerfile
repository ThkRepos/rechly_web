# Used by the rechly.de Coolify app (build pack "Dockerfile", location
# /deploy/coolify/Dockerfile, "Include Source Commit in Build" on).
# It builds nothing: it starts the image that .github/workflows/image.yml
# already built on GitHub for the same commit, so the server never runs
# `next build`. Runtime environment variables stay in Coolify.
ARG SOURCE_COMMIT
FROM ghcr.io/myaxyo/rechly_web:sha-${SOURCE_COMMIT}
