#!/usr/bin/env python3
"""Vide un bucket S3 versionne (objets, versions anciennes, delete markers).
Usage: empty_bucket.py <bucket> [region]"""
import sys

import boto3
from botocore.exceptions import ClientError


def empty_bucket(bucket_name, region="us-east-1"):
    s3 = boto3.client("s3", region_name=region)
    try:
        s3.head_bucket(Bucket=bucket_name)
    except ClientError:
        print(f"Bucket {bucket_name} absent ou inaccessible : rien a vider.")
        return 0
    deleted = 0
    while True:
        # On relit toujours depuis le debut : supprimer pendant une pagination saute des elements.
        page = s3.list_object_versions(Bucket=bucket_name, MaxKeys=1000)
        keys = [{"Key": v["Key"], "VersionId": v["VersionId"]}
                for v in page.get("Versions", []) + page.get("DeleteMarkers", [])]
        if not keys:
            break
        res = s3.delete_objects(Bucket=bucket_name, Delete={"Objects": keys, "Quiet": True})
        errors = res.get("Errors", [])
        if errors:
            raise RuntimeError(f"Suppression impossible : {errors[0]}")
        deleted += len(keys)
    print(f"Bucket {bucket_name} vide ({deleted} version(s)/marqueur(s) supprime(s)).")
    return deleted


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("Usage: empty_bucket.py <bucket> [region]")
    empty_bucket(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "us-east-1")
