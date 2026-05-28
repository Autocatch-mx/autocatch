.PHONY: all build test lint clean release

IMAGE_NAME ?= ghcr.io/openautocatch/mta
VERSION ?= $(shell git describe --tags --always 2>/dev/null || echo "dev")

all: lint test build

build:
	docker build -t $(IMAGE_NAME):$(VERSION) .
	docker tag $(IMAGE_NAME):$(VERSION) $(IMAGE_NAME):latest

test:
	npm test

lint:
	shellcheck wrapper.sh entrypoint.sh
	hadolint Dockerfile

clean:
	docker rmi $(IMAGE_NAME):$(VERSION) 2>/dev/null || true

release: build
	docker push $(IMAGE_NAME):$(VERSION)
	docker push $(IMAGE_NAME):latest

run:
	docker-compose up -d

logs:
	docker-compose logs -f

stop:
	docker-compose down

restart: stop run

.PHONY: test-integration
test-integration: build
	docker-compose -f test/docker-compose.yml up --abort-on-container-exit
