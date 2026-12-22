# AgriVision AI - ML service image for a free Hugging Face Docker Space.
#
# This Space holds only this file and README.md. The build clones the public
# GitHub repo and runs ml-service from it, so the trained models
# (ml-service/app/models) come straight from GitHub and no Git LFS is needed.
# A push to GitHub main makes the next Space restart/rebuild pick up the change.
FROM python:3.11-slim

ARG REPO_OWNER=maheshhonrao66-prog
ARG REPO_NAME=agrivsion
ARG REPO_REF=main

RUN apt-get update && apt-get install -y --no-install-recommends git libgomp1 curl \
    && rm -rf /var/lib/apt/lists/*

# Hugging Face runs the container as user 1000.
RUN useradd -m -u 1000 user
WORKDIR /home/user

# Dependencies first, so the slow torch install is cached unless requirements change.
ADD https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_REF}/ml-service/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

# The branch's latest commit id: when it changes, the clone below is redone.
ADD https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/commits/${REPO_REF} /tmp/latest-commit.json
RUN git clone --depth 1 --branch ${REPO_REF} https://github.com/${REPO_OWNER}/${REPO_NAME}.git src \
    && chown -R user:user src

USER user
ENV HOME=/home/user PYTHONUNBUFFERED=1 PORT=7860
WORKDIR /home/user/src/ml-service
EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
