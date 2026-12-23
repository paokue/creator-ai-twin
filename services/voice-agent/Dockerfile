FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml ./
RUN pip install --no-cache-dir ".[voice]"
COPY . .
CMD ["python", "agent.py"]
